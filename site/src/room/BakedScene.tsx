import { useFrame, useLoader, useThree } from '@react-three/fiber'
import { useCursor, useGLTF } from '@react-three/drei'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { focusTargets, type ScreenId, screens } from './screenPortal'
import { wasJustDragged } from './vantages'

/**
 * Ink-only baked room (see /blender/bake_room.py, bake_textures.mjs, optimize_glb.mjs).
 *
 * Every surface uses an unlit MeshBasicMaterial (pre-baked Ink tone / texture × grayscale lightmap)
 * with zero PBR shaders, zero vertex normals, and zero realtime lights. InkEffect turns the
 * luminance + depth buffer into a two-tone halftone pen print (cobalt on white by day, blueprint
 * cream on navy by night).
 */

const BASE = import.meta.env.BASE_URL
export const BAKED_GLB = `${BASE}room/room_baked.glb`
const LIGHTMAP_DAY = `${BASE}room/lightmap_day.webp`
const LIGHTMAP_NIGHT = `${BASE}room/lightmap_night.webp`
const LIGHTMAP_COZY = `${BASE}room/lightmap_cozy.webp`

const OUTSIDE_URLS = {
  day: `${BASE}room/outside_day.webp`,
  day_rain: `${BASE}room/outside_day_rain.webp`,
  night: `${BASE}room/outside_night.webp`,
  night_rain: `${BASE}room/outside_night_rain.webp`,
} as const
type OutsideKey = keyof typeof OUTSIDE_URLS

// Shared 1×1 white texture so textured and solid-color meshes share one compiled WebGL program.
const WHITE_TEX = (() => {
  const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat)
  t.colorSpace = THREE.SRGBColorSpace
  t.generateMipmaps = false
  t.minFilter = THREE.NearestFilter
  t.magFilter = THREE.NearestFilter
  t.needsUpdate = true
  return t
})()

// Kick off GLB parsing and day-lightmap decoding in parallel as soon as the lazy Room chunk loads.
if (
  typeof window !== 'undefined' &&
  __HAS_BAKED__ &&
  !new URLSearchParams(location.search).has('realtime') &&
  location.hash !== '#simple' &&
  location.hash !== '#laptop'
) {
  useGLTF.preload(BAKED_GLB, false, true)
  useLoader.preload(THREE.TextureLoader, LIGHTMAP_DAY)
}

function configureLightmap(t: THREE.Texture) {
  t.flipY = false
  t.colorSpace = THREE.SRGBColorSpace
  t.channel = 1
  t.generateMipmaps = true
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.anisotropy = 8
  return t
}

const EXPOSURE = { day: 1.28, night: 1.2, cozy: 0.72 }

// Emissive fixtures at night render bright white so they read as solid glowing light in the blueprint halftone.
const EMIT_KEYS = ['emit_parol', 'emit_bulb', 'emit_ceiling', 'emit_neon', 'emit_fairy', 'emit_bedglow', 'emit_readlamp', 'emit_arclamp'] as const
const HOT_WHITE = new THREE.Color(2.5, 2.5, 2.5)
const SKY_DAY = new THREE.Color(1.7, 1.7, 1.7)
const SKY_NIGHT = new THREE.Color(1, 1, 1)

export type ClickSpec = {
  id: string
  label: string
  labelY: number
  hint?: boolean
  found?: boolean
  ping?: boolean
  onClick: () => void
}

type Props = {
  night: boolean
  cozy: boolean
  rainy: boolean
  playing: boolean
  clickables: ClickSpec[]
  cutaway: boolean
  onReady?: () => void
}

function clickId(o: THREE.Object3D | null): string | null {
  for (; o; o = o.parent) if (o.name.startsWith('clk_')) return o.name.slice(4)
  return null
}
function hasAncestorPrefix(o: THREE.Object3D | null, prefix: string): boolean {
  for (; o; o = o.parent) if (o.name.startsWith(prefix)) return true
  return false
}
const tagged = (o: THREE.Object3D, prefix: string) => o.name.startsWith(prefix) || !!o.parent?.name.startsWith(prefix)

export default function BakedScene({ night, cozy, rainy, playing, clickables, cutaway, onReady }: Props) {
  const invalidate = useThree((s) => s.invalidate)
  const gl = useThree((s) => s.gl)
  const camera = useThree((s) => s.camera)
  const rootScene = useThree((s) => s.scene)
  const gltf = useGLTF(BAKED_GLB, false, true)
  const dayMap = useLoader(THREE.TextureLoader, LIGHTMAP_DAY)
  const [nightMap, setNightMap] = useState<THREE.Texture | null>(null)
  const [cozyMap, setCozyMap] = useState<THREE.Texture | null>(null)
  const readyCb = useRef(onReady)
  readyCb.current = onReady
  const readyFired = useRef(false)

  // One-time material conversion: pure MeshBasicMaterial across the entire room (zero PBR shaders).
  const scene = useMemo(() => {
    configureLightmap(dayMap)
    const baked: { m: THREE.MeshBasicMaterial; dayBoost: number }[] = []
    const emitters: { key: string; mesh: THREE.Mesh; normal: THREE.Material }[] = []
    const hotMat = new THREE.MeshBasicMaterial({ color: HOT_WHITE, toneMapped: false, side: THREE.DoubleSide })
    const screenMats: THREE.MeshBasicMaterial[] = []
    let outside: THREE.Mesh | null = null
    const outsideMat = new THREE.MeshBasicMaterial({ map: WHITE_TEX, color: SKY_DAY, toneMapped: false })
    const nodes: Record<string, THREE.Object3D> = {}
    const cutawayTrim: THREE.Object3D[] = []

    let preTaggedCutaway = false
    gltf.scene.traverse((o) => {
      if (o.name) {
        nodes[o.name] = o
        if (o.name.startsWith('cutaway_')) preTaggedCutaway = true
      }
    })
    if (!preTaggedCutaway) gltf.scene.updateMatrixWorld(true)

    const matCache = new Map<string, THREE.MeshBasicMaterial>()
    const box = new THREE.Box3()
    const dims = new THREE.Vector3()

    gltf.scene.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      const src = mesh.material as THREE.MeshStandardMaterial

      if (preTaggedCutaway) {
        if (hasAncestorPrefix(mesh, 'cutaway_')) cutawayTrim.push(mesh)
      } else {
        if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
        box.copy(mesh.geometry.boundingBox!).applyMatrix4(mesh.matrixWorld).getSize(dims)
        const alongX = dims.x > 5 && dims.z < 0.08 && box.min.z > 2.9
        const alongZ = dims.z > 5 && dims.x < 0.08 && box.min.x > 2.9
        let inBed = false
        mesh.traverseAncestors((a) => void (a.name === 'model_bed' && (inBed = true)))
        const againstFrontWall = (box.min.z + box.max.z) / 2 > 2.35 && !inBed
        const onRightWall = box.min.x > 2.6
        const cy = (box.min.y + box.max.y) / 2
        const cz = (box.min.z + box.max.z) / 2
        if (onRightWall && cz > -1.65 && cz < -0.3 && cy > 1.4 && cy < 3.0) {
          mesh.visible = false
          return
        }
        if (alongX || alongZ || againstFrontWall || onRightWall) cutawayTrim.push(mesh)
      }

      if (tagged(mesh, 'nobake_outside')) {
        outside = mesh
        mesh.material = outsideMat
        return
      }
      if (mesh.name.startsWith('nobake_screen_')) {
        const id = mesh.name.slice('nobake_screen_'.length) as ScreenId
        if (src.map) {
          src.map.colorSpace = THREE.SRGBColorSpace
          src.map.anisotropy = 8
        }
        const m = new THREE.MeshBasicMaterial({
          map: src.map ?? WHITE_TEX,
          toneMapped: false,
        })
        screenMats.push(m)
        mesh.material = m
        screens[id] = mesh
        return
      }

      if (mesh.name === 'live_cork') focusTargets.cork.mesh = mesh

      if (src.name.startsWith('glass')) {
        let g = matCache.get('glass')
        if (!g) {
          g = new THREE.MeshBasicMaterial({
            color: src.color,
            transparent: true,
            opacity: 0.25,
            depthWrite: false,
            side: THREE.DoubleSide,
          })
          matCache.set('glass', g)
        }
        mesh.material = g
        mesh.renderOrder = 5
        return
      }

      const cutout = src.alphaTest > 0 || src.name.startsWith('hd_mesh')
      const isPrintArt = src.name.startsWith('ink_print_atlas') || src.name === 'live_posters'
      const hasVC = !!mesh.geometry.getAttribute('color')
      const key = `${src.uuid}|${hasVC ? 1 : 0}`
      let m = matCache.get(key)
      if (!m) {
        if (src.map && (isPrintArt || mesh.name.startsWith('live_'))) src.map.anisotropy = 8
        m = new THREE.MeshBasicMaterial({
          map: src.map ?? WHITE_TEX,
          color: src.color.clone(),
          transparent: false,
          opacity: 1,
          side: cutout ? THREE.DoubleSide : src.side,
          alphaTest: cutout ? Math.max(src.alphaTest, 0.5) : 0,
          lightMap: dayMap,
          vertexColors: hasVC,
        })
        matCache.set(key, m)
        baked.push({ m, dayBoost: isPrintArt ? 1.45 : 1 })
      }

      mesh.material = m
      const hotKey = EMIT_KEYS.find((k) => tagged(mesh, k))
      if (hotKey) emitters.push({ key: hotKey, mesh, normal: m })
    })

    const chandelier = nodes.emit_ceiling?.parent
    if (chandelier && chandelier !== gltf.scene) chandelier.visible = false
    if (nodes.clk_baybayin) nodes.clk_baybayin.visible = false
    focusTargets.certs.mesh = nodes.clk_credentials ?? null

    // Zero-draw-cost invisible hit proxies for slender/gapped clickables (guitar & paired certificates).
    const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false })
    const addHitProxy = (parent: THREE.Object3D | undefined, size: [number, number, number], offset: [number, number, number]) => {
      if (!parent || parent.getObjectByName('__hit_proxy')) return
      const proxy = new THREE.Mesh(new THREE.BoxGeometry(...size), hitMat)
      proxy.name = '__hit_proxy'
      proxy.position.set(...offset)
      parent.add(proxy)
    }
    addHitProxy(nodes.clk_guitar, [0.58, 1.16, 0.48], [0, 0.58, 0])
    addHitProxy(nodes.clk_credentials, [1.18, 0.48, 0.08], [0, 0, 0.02])

    return {
      baked,
      emitters,
      hotMat,
      outside: outside as THREE.Mesh | null,
      outsideMat,
      nodes,
      cutawayTrim,
      screenMats,
    }
  }, [gltf, dayMap])

  // Prefetch night & cozy grayscale lightmaps after initial paint.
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

  // Load the pre-baked grayscale Manila window backdrop lazily only once inside the room.
  const outsideCacheRef = useRef<Partial<Record<OutsideKey, THREE.Texture>>>({})
  const [outsideTex, setOutsideTex] = useState<THREE.Texture | null>(null)
  const outsideKey: OutsideKey = night ? (rainy ? 'night_rain' : 'night') : rainy ? 'day_rain' : 'day'
  useEffect(() => {
    if (cutaway) return
    const cached = outsideCacheRef.current[outsideKey]
    if (cached) {
      setOutsideTex(cached)
      return
    }
    let active = true
    new THREE.TextureLoader().load(OUTSIDE_URLS[outsideKey], (t) => {
      if (!active) return void t.dispose()
      t.colorSpace = THREE.SRGBColorSpace
      t.anisotropy = 4
      gl.initTexture(t)
      outsideCacheRef.current[outsideKey] = t
      setOutsideTex(t)
    })
    return () => {
      active = false
    }
  }, [cutaway, outsideKey, gl])
  useEffect(() => {
    const cache = outsideCacheRef.current
    return () => {
      for (const t of Object.values(cache)) t?.dispose()
    }
  }, [])

  // Day / night / rain: swap grayscale lightmap, toggle emitters, update window backdrop.
  useEffect(() => {
    const mode = !night ? 'day' : cozy ? 'cozy' : 'night'
    const map = mode === 'day' ? dayMap : mode === 'cozy' ? (cozyMap ?? nightMap ?? dayMap) : (nightMap ?? dayMap)
    const k = (mode === 'day' ? EXPOSURE.day * (rainy ? 0.7 : 1) : EXPOSURE[mode]) * Math.PI
    for (const { m, dayBoost } of scene.baked) {
      m.lightMap = map
      m.lightMapIntensity = k * (mode === 'day' ? dayBoost : 1)
    }
    for (const e of scene.emitters) e.mesh.material = night && (!cozy || e.key === 'emit_bulb') ? scene.hotMat : e.normal
    if (scene.nodes.cup_day) scene.nodes.cup_day.visible = !night
    if (scene.nodes.cup_night) scene.nodes.cup_night.visible = night
    for (const m of scene.screenMats) m.color.setScalar(mode === 'cozy' ? 1.35 : 1)
    if (scene.outside) {
      scene.outsideMat.map = outsideTex ?? WHITE_TEX
      scene.outsideMat.color.copy(night ? SKY_NIGHT : SKY_DAY)
    }
    invalidate()
  }, [night, cozy, rainy, scene, dayMap, nightMap, cozyMap, outsideTex, invalidate])

  const [hover, setHover] = useState<string | null>(null)
  useCursor(!!hover)
  useEffect(() => {
    if (scene.outside) scene.outside.visible = !cutaway
    for (const m of scene.cutawayTrim) m.visible = !cutaway
    if (cutaway) setHover(null)
    invalidate()
  }, [cutaway, scene, invalidate])

  // Pre-warm GPU textures and compile lightweight MeshBasicMaterial shaders up front.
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
      if (!o.visible) return
      const mats = (o as THREE.Mesh).material
      for (const mat of Array.isArray(mats) ? mats : mats ? [mats] : []) {
        const mm = mat as THREE.MeshBasicMaterial
        add(mm.map)
        add(mm.lightMap)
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
    gl.compileAsync(gltf.scene, camera, rootScene)
      .catch(() => {})
      .finally(() => {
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
  }, [gl, camera, rootScene, gltf, dayMap, invalidate])

  const byId = useMemo(() => Object.fromEntries(clickables.map((c) => [c.id, c])), [clickables])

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
          if (wasJustDragged()) return
          const id = clickId(e.object)
          if (!id || !byId[id]) return
          e.stopPropagation()
          setHover(null)
          byId[id].onClick()
        }}
      />
      {clickables.map((c) => (
        <HoverLabel
          key={c.id}
          node={scene.nodes[`clk_${c.id}`]}
          text={c.label}
          labelY={c.labelY}
          hovered={hover === c.id}
          hint={!!c.hint}
          found={!!c.found}
          ping={!!c.ping}
        />
      ))}
    </>
  )
}

const SPARKLE_SVG =
  '<svg class="room-ping__star" viewBox="0 0 100 100" aria-hidden="true"><path d="M50 0C54 34 66 46 100 50C66 54 54 66 50 100C46 66 34 54 0 50C34 46 46 34 50 0Z"/></svg>'

function HoverLabel({
  node,
  text,
  labelY,
  hovered,
  hint,
  found,
  ping,
}: {
  node?: THREE.Object3D
  text: string
  labelY: number
  hovered: boolean
  hint: boolean
  found: boolean
  ping: boolean
}) {
  const el = useMemo(() => {
    const wrap = document.createElement('div')
    wrap.className = 'room-label-anchor'
    const label = document.createElement('div')
    const beacon = document.createElement('div')
    beacon.className = 'room-ping'
    beacon.innerHTML = SPARKLE_SVG
    wrap.appendChild(label)
    wrap.appendChild(beacon)
    return wrap
  }, [])
  const anchor = useMemo(() => new THREE.Vector3(), [])
  const target = useMemo(() => new THREE.Vector3(), [])
  const showPing = ping && !found && !hovered && !hint

  useEffect(() => {
    document.getElementById('room-labels')?.appendChild(el)
    return () => el.remove()
  }, [el])

  useEffect(() => {
    const inner = el.firstChild as HTMLDivElement
    const beacon = el.lastChild as HTMLDivElement
    inner.textContent = text
    inner.className = `room-label${hovered || hint ? ' room-label--on' : ''}${hint && !hovered ? ' room-label--hint' : ''}${found ? ' room-label--found' : ''}`
    beacon.className = `room-ping${showPing ? ' room-ping--on' : ''}`
  }, [el, text, hovered, hint, found, showPing])

  useFrame(({ camera, size, invalidate }, dt) => {
    if (!node) return
    const s = hovered ? 1.05 : 1
    node.scale.lerp(target.set(s, s, s), 1 - Math.exp(-dt * 14))
    if (Math.abs(node.scale.x - s) > 0.001) invalidate()
    if (!hovered && !hint && !showPing) {
      el.style.visibility = 'hidden'
      return
    }
    anchor.set(0, labelY, 0)
    node.localToWorld(anchor).project(camera)
    const inFront = anchor.z > -1 && anchor.z < 1
    const inFrame = Math.abs(anchor.x) <= 0.96 && Math.abs(anchor.y) <= 0.92
    el.style.transform = `translate(${(((anchor.x + 1) / 2) * size.width).toFixed(1)}px, ${(((1 - anchor.y) / 2) * size.height).toFixed(1)}px)`
    el.style.visibility = inFront && (hovered || hint || inFrame) ? 'visible' : 'hidden'
  })
  return null
}
