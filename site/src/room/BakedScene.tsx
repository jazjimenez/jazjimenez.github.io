import { useFrame, useLoader, useThree } from '@react-three/fiber'
import { useCursor, useGLTF } from '@react-three/drei'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { liveCorkboard, livePoster, onLiveTextureChange } from './liveTextures'
import { focusTargets, type ScreenId, screens } from './screenPortal'
import { codeEditorTexture, monitorTexture, outsideTexture } from './textures'

/**
 * The room with lighting baked in Blender (see /blender/bake_room.py).
 *
 * Every surface is drawn as   base texture × baked lightmap   with no realtime lights, shadows or
 * ambient occlusion — Cycles already computed sunlight, bounce light and soft shadows offline.
 * Day/night is just a swap of the lightmap texture.
 */

const BASE = import.meta.env.BASE_URL
export const BAKED_GLB = `${BASE}room/room_baked.glb`
const LIGHTMAP_DAY = `${BASE}room/lightmap_day.webp`
const LIGHTMAP_NIGHT = `${BASE}room/lightmap_night.webp`
const LIGHTMAP_COZY = `${BASE}room/lightmap_cozy.webp`

function configureLightmap(t: THREE.Texture) {
  t.flipY = false // glTF UV convention
  t.colorSpace = THREE.SRGBColorSpace
  t.channel = 1 // TEXCOORD_1 = lightmap UVs
  // Mipmaps + anisotropic filtering: without them, small far-away surfaces (books, window grid)
  // pick lightmap texels almost at random and sparkle as the view moves. The bake leaves wide
  // padding around each atlas island, so the smaller mip levels don't bleed between islands.
  t.generateMipmaps = true
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.anisotropy = 8
  return t
}

// On-screen brightness of the baked light, like a camera's exposure for the interior.
// Lightmaps are stored normalized (1.0 ≈ the brightest interior light), so these are relative gains.
const EXPOSURE = { day: 1.6, night: 1.25, cozy: 0.72 }

// Light-emitting things glow at night (values > 1 feed the bloom pass).
const HOT: Record<string, THREE.Color> = {
  emit_parol: new THREE.Color(3.2, 1.7, 0.5),
  emit_bulb: new THREE.Color(6, 4.2, 2.2),
  emit_ceiling: new THREE.Color(2.4, 2.05, 1.6),
  emit_neon: new THREE.Color(3.4, 2.6, 0.9),
  emit_fairy: new THREE.Color(3.2, 2.0, 0.9),
  emit_bedglow: new THREE.Color(3.0, 2.2, 1.3),
  emit_readlamp: new THREE.Color(3.0, 2.3, 1.4),
  emit_arclamp: new THREE.Color(4.0, 3.0, 1.7),
}
const SKY_DAY = new THREE.Color(1.7, 1.7, 1.7)
const SKY_NIGHT = new THREE.Color(1, 1, 1)

export type ClickSpec = { id: string; label: string; labelY: number; hint?: boolean; onClick: () => void }

type Props = {
  night: boolean
  /** night with just the desk lamp, laptop and window */
  cozy: boolean
  rainy: boolean
  playing: boolean
  clickables: ClickSpec[]
  /** Seen from outside (welcome page): hide the street backdrop that would float behind the room. */
  cutaway: boolean
  /** Ink mode (?ink): drop the colour textures so only the baked light is left to print as halftone. */
  ink?: boolean
  /** Called once the GLB, lightmaps and shaders are compiled and ready to draw. */
  onReady?: () => void
}

/** Name of the nearest clk_* ancestor, i.e. which interactive object was hit. */
function clickId(o: THREE.Object3D | null): string | null {
  for (; o; o = o.parent) if (o.name.startsWith('clk_')) return o.name.slice(4)
  return null
}
const tagged = (o: THREE.Object3D, prefix: string) => o.name.startsWith(prefix) || !!o.parent?.name.startsWith(prefix)

export default function BakedScene({ night, cozy, rainy, playing, clickables, cutaway, ink = false, onReady }: Props) {
  const invalidate = useThree((s) => s.invalidate)
  const gl = useThree((s) => s.gl)
  const camera = useThree((s) => s.camera)
  const gltf = useGLTF(BAKED_GLB, true, true, (loader) => {
    loader.setMeshoptDecoder(MeshoptDecoder)
  })
  // Block first paint only on the daytime lightmap; night/cozy lightmaps stream in lazily afterwards.
  const dayMap = useLoader(THREE.TextureLoader, LIGHTMAP_DAY)
  const [nightMap, setNightMap] = useState<THREE.Texture | null>(null)
  const [cozyMap, setCozyMap] = useState<THREE.Texture | null>(null)
  const readyCb = useRef(onReady)
  readyCb.current = onReady
  const readyFired = useRef(false)

  // One-time material conversion: original texture/colour + baked lightmap (2nd UV set).
  const scene = useMemo(() => {
    configureLightmap(dayMap)
    const baked: (THREE.MeshBasicMaterial | THREE.MeshStandardMaterial)[] = []
    // textured surfaces that ink mode flattens to plain white (cut-outs and live pictures keep theirs)
    const flat: { m: THREE.MeshBasicMaterial | THREE.MeshStandardMaterial; map: THREE.Texture | null; color: THREE.Color }[] = []
    const emitters: { key: string; mesh: THREE.Mesh; normal: THREE.Material; hot: THREE.Material }[] = []
    const screenMats: THREE.MeshBasicMaterial[] = []
    let outside: THREE.Mesh | null = null
    const nodes: Record<string, THREE.Object3D> = {}
    // Long, thin trim (baseboards/crown) along the front and right walls: hidden in the cutaway view,
    // where those walls are invisible and the trim would float.
    const cutawayTrim: THREE.Mesh[] = []
    const box = new THREE.Box3()
    const dims = new THREE.Vector3()

    gltf.scene.traverse((o) => {
      if (o.name) nodes[o.name] = o
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      const src = mesh.material as THREE.MeshStandardMaterial
      box.setFromObject(mesh).getSize(dims)
      const alongX = dims.x > 5 && dims.z < 0.08 && box.min.z > 2.9
      const alongZ = dims.z > 5 && dims.x < 0.08 && box.min.x > 2.9
      // …and things standing against the front wall (wardrobe, door, clock) whose backs would face the camera
      let inBed = false
      mesh.traverseAncestors((a) => void (a.name === 'model_bed' && (inBed = true)))
      // (the bed stands along that wall too, but its foot faces the side, so it stays)
      const againstFrontWall = (box.min.z + box.max.z) / 2 > 2.35 && !inBed
      // …and things mounted on the right wall (bookshelf, neon), which would float where that wall is cut away
      const onRightWall = box.min.x > 2.6
      // the bookshelf and the flag neon above it are retired: hide them where they're baked into the GLB
      const cy = (box.min.y + box.max.y) / 2
      const cz = (box.min.z + box.max.z) / 2
      if (onRightWall && cz > -1.65 && cz < -0.3 && cy > 1.4 && cy < 3.0) {
        mesh.visible = false
        return
      }
      if (alongX || alongZ || againstFrontWall || onRightWall) cutawayTrim.push(mesh)
      if (tagged(mesh, 'nobake_outside')) {
        outside = mesh
        return
      }
      // Screens, posters and the corkboard: textures are drawn/loaded at runtime (they aren't in the GLB).
      if (mesh.name.startsWith('nobake_screen_')) {
        const id = mesh.name.slice('nobake_screen_'.length) as ScreenId
        const m = new THREE.MeshBasicMaterial({ map: id === 'monitor' ? monitorTexture() : codeEditorTexture(), toneMapped: false })
        screenMats.push(m)
        mesh.material = m
        screens[id] = mesh
        return
      }
      // Posters and the corkboard face are baked like everything else (they get the room's light and
      // shadows); only their picture is live, drawn/loaded in the browser instead of stored in the GLB.
      const poster = /^live_poster_(\d+)/.exec(mesh.name)
      const liveMap = poster ? livePoster(Number(poster[1])) : mesh.name === 'live_cork' ? liveCorkboard() : null
      if (mesh.name === 'live_cork') focusTargets.cork.mesh = mesh
      // The office chair's woven mesh is a cut-out texture: see-through gaps, solid threads.
      const cutout = src.alphaTest > 0 || src.name.startsWith('hd_mesh')
      const common = {
        map: liveMap ?? src.map,
        color: liveMap ? new THREE.Color(1, 1, 1) : src.color,
        // Draw everything opaque (cut-outs use alpha testing instead). Overlapping translucent layers
        // — the two capiz sashes — can't be depth-sorted reliably and flicker as the camera moves.
        transparent: false,
        opacity: 1,
        side: cutout ? THREE.DoubleSide : src.side,
        alphaTest: cutout ? Math.max(src.alphaTest, 0.5) : 0,
        lightMap: dayMap,
      }
      // The mason jar's glass: see-through, with sharp environment reflections.
      if (src.name.startsWith('glass')) {
        const g = new THREE.MeshStandardMaterial({
          color: src.color,
          transparent: true,
          opacity: Math.min(src.opacity, 0.3),
          roughness: 0.05,
          metalness: 0,
          envMapIntensity: 1.3,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
        // no lightmap: glass has no diffuse surface to bake light onto — it's lit by reflections only
        mesh.material = g
        mesh.renderOrder = 5
        return
      }
      // Polished things (floor, lacquered desk, metal) keep cheap environment reflections.
      const glossy = src.roughness <= 0.5 || src.metalness >= 0.5
      const m = glossy
        ? new THREE.MeshStandardMaterial({ ...common, roughness: src.roughness, metalness: src.metalness, envMapIntensity: 0.45 })
        : new THREE.MeshBasicMaterial(common)
      baked.push(m)
      if (!cutout && !liveMap) flat.push({ m, map: m.map, color: m.color.clone() })
      mesh.material = m
      const hotKey = Object.keys(HOT).find((k) => tagged(mesh, k))
      if (hotKey) emitters.push({ key: hotKey, mesh, normal: m, hot: new THREE.MeshBasicMaterial({ color: HOT[hotKey], toneMapped: false }) })
    })
    // the capiz chandelier is retired: hide the group that holds its bulb (rings, shells, threads)
    const chandelier = nodes.emit_ceiling?.parent
    if (chandelier && chandelier !== gltf.scene) chandelier.visible = false
    // …and so is the baybayin scroll (gone from the GLB after the next re-bake)
    if (nodes.clk_baybayin) nodes.clk_baybayin.visible = false
    focusTargets.certs.mesh = nodes.clk_credentials ?? null
    return { baked, flat, emitters, outside: outside as THREE.Mesh | null, nodes, cutawayTrim, screenMats }
  }, [gltf, dayMap])

  // Prefetch night & cozy lightmaps after initial load (or immediately if the user toggles night early).
  useEffect(() => {
    let active = true
    let timer = 0
    const loader = new THREE.TextureLoader()
    const loadExtras = () => {
      if (!nightMap) {
        loader.load(LIGHTMAP_NIGHT, (t) => {
          if (!active) return void t.dispose()
          configureLightmap(t)
          gl.initTexture(t)
          setNightMap(t)
        })
      }
      if (!cozyMap) {
        loader.load(LIGHTMAP_COZY, (t) => {
          if (!active) return void t.dispose()
          configureLightmap(t)
          gl.initTexture(t)
          setCozyMap(t)
        })
      }
    }
    if (night) loadExtras()
    else timer = window.setTimeout(loadExtras, 1800)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [night, nightMap, cozyMap, gl])

  // Day / night / rain: swap the lightmap, light up the emitters, change the view outside.
  const outsideTex = useMemo(() => outsideTexture(night, rainy), [night, rainy])
  useEffect(() => {
    const mode = !night ? 'day' : cozy ? 'cozy' : 'night'
    const map = mode === 'day' ? dayMap : mode === 'cozy' ? (cozyMap ?? nightMap ?? dayMap) : (nightMap ?? dayMap)
    // ×π: three.js divides lightmap irradiance by π for Lambertian surfaces
    const k = (mode === 'day' ? EXPOSURE.day * (rainy ? 0.7 : 1) : EXPOSURE[mode]) * Math.PI
    for (const m of scene.baked) {
      m.lightMap = map
      m.lightMapIntensity = k
    }
    // cozy: only the desk lamp glows (ceiling light and parol are off)
    for (const e of scene.emitters) e.mesh.material = night && (!cozy || e.key === 'emit_bulb') ? e.hot : e.normal
    // hot coffee by day, iced coffee at night
    if (scene.nodes.cup_day) scene.nodes.cup_day.visible = !night
    if (scene.nodes.cup_night) scene.nodes.cup_night.visible = night
    // the screens are light sources too — a touch brighter in the dark
    for (const m of scene.screenMats) m.color.setScalar(mode === 'cozy' ? 1.35 : 1)
    if (scene.outside) scene.outside.material = new THREE.MeshBasicMaterial({ map: outsideTex, color: night ? SKY_NIGHT : SKY_DAY, toneMapped: false })
    invalidate()
  }, [night, cozy, rainy, scene, dayMap, nightMap, cozyMap, outsideTex, invalidate])


  useEffect(() => {
    for (const f of scene.flat) {
      f.m.map = ink ? null : f.map
      // keep a hint of each surface's own tone so dark things (monitor, record) still read darker
      if (ink) {
        const l = 0.2126 * f.color.r + 0.7152 * f.color.g + 0.0722 * f.color.b
        f.m.color.setScalar(f.map ? 0.85 : 0.35 + 0.65 * Math.min(1, l * 1.4))
      } else f.m.color.copy(f.color)
      f.m.needsUpdate = true
    }
    invalidate()
  }, [ink, scene, invalidate])

  // Pre-warm the GPU: upload the daytime lightmap and mesh textures and compile every shader up front.
  useEffect(() => {
    const seen = new Set<THREE.Texture>()
    const add = (t: THREE.Texture | null | undefined) => {
      if (t && !seen.has(t)) {
        seen.add(t)
        gl.initTexture(t)
      }
    }
    add(dayMap)
    gltf.scene.traverse((o) => {
      const mats = (o as THREE.Mesh).material
      for (const mat of Array.isArray(mats) ? mats : mats ? [mats] : []) {
        const mm = mat as THREE.MeshStandardMaterial
        add(mm.map)
        add(mm.lightMap)
      }
    })
    // compile with everything visible (the hidden cup too) so no shader is left to build later
    const hidden: THREE.Object3D[] = []
    gltf.scene.traverse((o) => {
      if (!o.visible) {
        hidden.push(o)
        o.visible = true
      }
    })
    let cancelled = false
    let raf = 0
    const signalReady = () => {
      if (cancelled || readyFired.current) return
      readyFired.current = true
      readyCb.current?.()
    }
    const safety = window.setTimeout(signalReady, 2500)
    gl.compileAsync(gltf.scene, camera)
      .catch(() => {})
      .finally(() => {
        hidden.forEach((o) => (o.visible = false))
        invalidate()
        raf = requestAnimationFrame(() => {
          clearTimeout(safety)
          signalReady()
        })
      })
    return () => {
      cancelled = true
      clearTimeout(safety)
      cancelAnimationFrame(raf)
    }
  }, [gl, camera, gltf, dayMap, invalidate])

  // posters / corkboard photos arrive after load: redraw once they do
  useEffect(() => onLiveTextureChange(invalidate), [invalidate])

  // ---- interaction: one handler on the whole room, resolved to the clk_* object that was hit ----
  const [hover, setHover] = useState<string | null>(null)
  useCursor(!!hover)
  useEffect(() => {
    if (scene.outside) scene.outside.visible = !cutaway
    for (const m of scene.cutawayTrim) m.visible = !cutaway
    if (cutaway) setHover(null)
    invalidate()
  }, [cutaway, scene, invalidate])
  const byId = useMemo(() => Object.fromEntries(clickables.map((c) => [c.id, c])), [clickables])

  // ---- animated parts ----
  useFrame((st, dt) => {
    const n = scene.nodes
    if (playing && n.anim_record_disc) {
      n.anim_record_disc.rotation.y -= dt * 3.5
      st.invalidate()
    }
  })
  useEffect(() => {
    const tick = () => {
      const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Manila', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(new Date())
      const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0)
      const m = get('minute')
      const h = get('hour') % 12
      if (scene.nodes.anim_clock_minute) scene.nodes.anim_clock_minute.rotation.z = -(m / 60) * Math.PI * 2
      if (scene.nodes.anim_clock_hour) scene.nodes.anim_clock_hour.rotation.z = -((h + m / 60) / 12) * Math.PI * 2
      invalidate()
    }
    tick()
    const id = setInterval(tick, 30_000)
    return () => clearInterval(id)
  }, [scene, invalidate])

  return (
    <>
      <primitive
        object={gltf.scene}
        onPointerMove={(e: { object: THREE.Object3D; stopPropagation: () => void }) => {
          e.stopPropagation()
          const id = clickId(e.object)
          if (id !== hover) setHover(id && byId[id] ? id : null)
        }}
        onPointerOut={() => setHover(null)}
        onClick={(e: { object: THREE.Object3D; stopPropagation: () => void }) => {
          const id = clickId(e.object)
          if (!id || !byId[id]) return
          e.stopPropagation()
          setHover(null)
          byId[id].onClick()
        }}
      />
      {clickables.map((c) => (
        <HoverLabel key={c.id} node={scene.nodes[`clk_${c.id}`]} text={c.label} labelY={c.labelY} hovered={hover === c.id} hint={!!c.hint} />
      ))}
    </>
  )
}

/** Floating DOM label + gentle hover "lift" for an interactive object (same look as the realtime room). */
function HoverLabel({ node, text, labelY, hovered, hint }: { node?: THREE.Object3D; text: string; labelY: number; hovered: boolean; hint: boolean }) {
  const el = useMemo(() => {
    const wrap = document.createElement('div')
    wrap.className = 'room-label-anchor'
    wrap.appendChild(document.createElement('div'))
    return wrap
  }, [])
  const anchor = useMemo(() => new THREE.Vector3(), [])
  const target = useMemo(() => new THREE.Vector3(), [])
  useEffect(() => {
    document.getElementById('room-labels')?.appendChild(el)
    return () => el.remove()
  }, [el])
  useEffect(() => {
    const inner = el.firstChild as HTMLDivElement
    inner.textContent = text
    inner.className = `room-label${hovered || hint ? ' room-label--on' : ''}${hint && !hovered ? ' room-label--hint' : ''}`
  }, [el, text, hovered, hint])
  useFrame(({ camera, size, invalidate }, dt) => {
    if (!node) return
    const s = hovered ? 1.06 : 1
    node.scale.lerp(target.set(s, s, s), 1 - Math.exp(-dt * 14))
    if (Math.abs(node.scale.x - s) > 0.001) invalidate()
    if (!hovered && !hint) return
    anchor.set(0, labelY, 0)
    node.localToWorld(anchor).project(camera)
    el.style.transform = `translate(${(((anchor.x + 1) / 2) * size.width).toFixed(1)}px, ${(((1 - anchor.y) / 2) * size.height).toFixed(1)}px)`
    el.style.visibility = anchor.z < 1 ? 'visible' : 'hidden'
  })
  return null
}
