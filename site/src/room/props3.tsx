import { RoundedBox } from '@react-three/drei'
import { useMemo, type ReactNode } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { wood } from './props'

/*
 * Real CC0 furniture and plants, kept sparse: a plant in each empty corner, a nightstand by the bed,
 * a rug to ground the middle of the floor, and a real 8 mm projector.
 *
 * At bake time a group named `ph_<id>` is replaced by the Poly Haven model with that id
 * (blender/polyhaven_models.py, fetched by blender/fetch_assets.py). The simple shapes below are only
 * stand-ins: they mark the spot and show in the realtime-lit fallback room.
 */

type GroupProps = { position?: [number, number, number]; rotation?: [number, number, number]; children?: ReactNode }

/** Stand-in for Poly Haven model `id`, swapped for the real one when the room is baked. Origin = where it stands; +z faces the room. */
export function PolyHaven({ id, scale, children, ...group }: GroupProps & { id: string; scale?: number }) {
  return (
    <group name={`ph_${id}`} userData={scale ? { scale } : {}} {...group}>
      {children ?? (
        <mesh position={[0, 0.05, 0]}>
          <boxGeometry args={[0.1, 0.1, 0.1]} />
          <meshStandardMaterial color="#8a7a66" />
        </mesh>
      )}
    </group>
  )
}

const merged = (parts: THREE.BufferGeometry[]) => {
  const g = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)))!
  parts.forEach((p) => p.dispose())
  return g
}

/** Seeded random, so the plants grow the same way every load (and every bake). */
const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646

const TERRACOTTA = '#a9573a'
const LEAF_DARK = '#2f5230'

/** A plain round wool rug: oatmeal with one darker ring near the edge. */
export function RoundRug() {
  return (
    <group>
      <mesh position={[0, 0.006, 0]} receiveShadow>
        <cylinderGeometry args={[0.95, 0.95, 0.012, 64]} />
        <meshStandardMaterial color="#cdbb9c" roughness={1} />
      </mesh>
      <mesh position={[0, 0.0125, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <ringGeometry args={[0.8, 0.86, 64]} />
        <meshStandardMaterial color="#8a7457" roughness={1} />
      </mesh>
    </group>
  )
}


/** One leaf: a flattened, pointed ellipsoid of size `s`, turned to `yaw`, tipped by `tilt`. */
function leaf(s: number, x: number, y: number, z: number, yaw: number, tilt: number) {
  const g = new THREE.SphereGeometry(1, 8, 5)
  g.scale(s * 0.62, s * 0.08, s)
  // pointed tip: pull the far end out
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const zz = p.getZ(i)
    if (zz > 0) p.setX(i, p.getX(i) * (1 - (zz / s) * 0.55))
  }
  g.translate(0, 0, s * 0.9)
  g.rotateX(tilt)
  g.rotateY(yaw)
  g.translate(x, y, z)
  return g
}

/** Snake plant (sansevieria) in a tall terracotta pot: stiff, banded blades. */
export function SnakePlant() {
  const blades = useMemo(() => {
    const r = seeded(11)
    const parts: THREE.BufferGeometry[] = []
    for (let i = 0; i < 14; i++) {
      const h = 0.5 + r() * 0.45
      const g = new THREE.ConeGeometry(0.035 + r() * 0.015, h, 4, 1)
      g.scale(1, 1, 0.22)
      g.translate(0, h / 2, 0)
      g.rotateZ((r() - 0.5) * 0.35)
      g.rotateX((r() - 0.5) * 0.35)
      g.rotateY(r() * Math.PI)
      const a = r() * Math.PI * 2
      g.translate(Math.cos(a) * 0.06 * r(), 0.42, Math.sin(a) * 0.06 * r())
      parts.push(g)
    }
    return merged(parts)
  }, [])
  return (
    <group>
      <mesh position={[0, 0.21, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.17, 0.13, 0.42, 24]} />
        <meshStandardMaterial color={TERRACOTTA} roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.41, 0]}>
        <cylinderGeometry args={[0.155, 0.155, 0.01, 24]} />
        <meshStandardMaterial color="#3a2616" roughness={1} />
      </mesh>
      <mesh geometry={blades} castShadow>
        <meshStandardMaterial color={LEAF_DARK} roughness={0.55} />
      </mesh>
    </group>
  )
}

/** A tall rubber plant (goma): a woody stem and broad glossy leaves in tiers. Fills the empty front corner. */
export function RubberPlant() {
  const { stems, leaves } = useMemo(() => {
    const r = seeded(5)
    const st: THREE.BufferGeometry[] = []
    const lv: THREE.BufferGeometry[] = []
    for (const [bx, bz, top] of [[0, 0, 1.55], [0.05, -0.04, 1.2], [-0.05, 0.05, 0.95]] as const) {
      const s = new THREE.CylinderGeometry(0.012, 0.018, top - 0.3, 6)
      s.translate(bx, 0.3 + (top - 0.3) / 2, bz)
      st.push(s)
      for (let y = 0.6; y < top; y += 0.085) {
        const a = y * 7 + bx * 40 + r()
        lv.push(leaf(0.09 + r() * 0.03, bx, y, bz, a, -0.35 - r() * 0.4))
      }
    }
    return { stems: merged(st), leaves: merged(lv) }
  }, [])
  return (
    <group>
      <mesh position={[0, 0.17, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.2, 0.16, 0.34, 24]} />
        <meshStandardMaterial color="#d9cdb8" roughness={0.8} />
      </mesh>
      <mesh geometry={stems} castShadow>
        <meshStandardMaterial color="#5b4430" roughness={0.9} />
      </mesh>
      <mesh geometry={leaves} castShadow>
        <meshStandardMaterial color="#2c4a2c" roughness={0.35} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}


/** A small succulent in a white pot (stand-in for Poly Haven's potted_plant_04). */
export function Succulent() {
  return (
    <group>
      <mesh position={[0, 0.045, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.06, 0.05, 0.09, 20]} />
        <meshStandardMaterial color="#ece6da" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.1, 0]} castShadow>
        <sphereGeometry args={[0.055, 14, 10]} />
        <meshStandardMaterial color="#6d8a5f" roughness={0.6} />
      </mesh>
    </group>
  )
}

/** Stand-in nightstand (Poly Haven's painted wooden one replaces it). The drawer faces the room (-x). */
export function Nightstand() {
  return (
    <group>
      <RoundedBox args={[0.5, 0.6, 0.5]} radius={0.015} position={[0, 0.31, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#9a6a45" roughness={0.6} />
      </RoundedBox>
      <mesh position={[-0.212, 0.38, 0]}>
        <boxGeometry args={[0.006, 0.16, 0.34]} />
        <meshStandardMaterial color="#6e4528" roughness={0.6} />
      </mesh>
      <mesh position={[-0.222, 0.38, 0]}>
        <boxGeometry args={[0.014, 0.014, 0.08]} />
        <meshStandardMaterial color="#c9a35a" roughness={0.3} metalness={0.8} />
      </mesh>
    </group>
  )
}

/* ---------- the game corner: bean bag, card table, floor cushion, board games ---------- */

/** A slouchy bean bag: flat-bottomed, a seat pressed in at the front and a higher back. Seat faces +z. */
export function BeanBag() {
  const geo = useMemo(() => {
    const g = new THREE.SphereGeometry(1, 48, 32)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i)
      let y = p.getY(i)
      const z = p.getZ(i)
      // squat and wide, with a flat bottom where it slumps onto the floor
      x *= 1 + 0.12 * Math.max(0, -y)
      y = Math.max(y * 0.72, -0.5)
      if (y > 0) {
        y += 0.32 * Math.max(0, -z) * y // the back rises
        y -= 0.3 * Math.exp(-(x * x + (z - 0.25) ** 2) / 0.22) * y // the seat is pressed in
      }
      p.setXYZ(i, x * 0.46, (y + 0.5) * 0.46, z * 0.46)
    }
    g.computeVertexNormals()
    return g
  }, [])
  return (
    <mesh geometry={geo} castShadow receiveShadow>
      <meshStandardMaterial color="#c4683f" roughness={0.95} />
    </mesh>
  )
}

const CARD_W = 0.063
const CARD_L = 0.088

/** One playing card lying flat: a white face up, or the red patterned back up. */
function Card({ position, yaw, faceUp = true }: { position: [number, number, number]; yaw: number; faceUp?: boolean }) {
  return (
    <mesh position={position} rotation={[0, yaw, 0]} castShadow receiveShadow>
      <boxGeometry args={[CARD_W, 0.0015, CARD_L]} />
      <meshStandardMaterial color={faceUp ? '#f6f2ea' : '#a8322b'} roughness={0.6} />
    </mesh>
  )
}

/** A low round wooden table mid-game: the deck, a fanned hand on each side and the discard pile. */
export function CardTable() {
  const TOP = 0.4
  const cards = useMemo(() => {
    const r = seeded(23)
    const out: { p: [number, number, number]; yaw: number; up: boolean }[] = []
    let y = TOP + 0.002
    // the face-down deck, a little squared up
    for (let i = 0; i < 10; i++, y += 0.0016) out.push({ p: [-0.05, y, 0], yaw: 0.2 + (r() - 0.5) * 0.05, up: false })
    // the discard pile beside it, messier
    y = TOP + 0.002
    for (let i = 0; i < 4; i++, y += 0.0016) out.push({ p: [0.06 + (r() - 0.5) * 0.02, y, 0.01 + (r() - 0.5) * 0.02], yaw: (r() - 0.5) * 0.9, up: true })
    // a hand fanned out face down on each side, left where the players got up
    for (const [cz, base] of [[0.17, Math.PI], [-0.17, 0]] as const) {
      for (let i = 0; i < 5; i++) {
        const a = base + (i - 2) * 0.22
        out.push({ p: [(i - 2) * 0.022, TOP + 0.002 + i * 0.0016, cz], yaw: a, up: false })
      }
    }
    return out
  }, [])
  return (
    <group>
      <mesh position={[0, TOP - 0.02, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.32, 0.32, 0.04, 48]} />
        <meshStandardMaterial map={wood()} color="#b98a5e" roughness={0.6} />
      </mesh>
      {[0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].map((a) => (
        <mesh key={a} position={[Math.cos(a) * 0.2, (TOP - 0.04) / 2, Math.sin(a) * 0.2]} rotation={[Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12]} castShadow>
          <cylinderGeometry args={[0.018, 0.013, TOP - 0.04, 10]} />
          <meshStandardMaterial color="#6e4a2e" roughness={0.7} />
        </mesh>
      ))}
      {cards.map((c, i) => (
        <Card key={i} position={c.p} yaw={c.yaw} faceUp={c.up} />
      ))}
      {/* the card box, open and empty */}
      <mesh position={[0.17, TOP + 0.012, -0.08]} rotation={[0, -0.5, 0]} castShadow>
        <boxGeometry args={[0.068, 0.022, 0.094]} />
        <meshStandardMaterial color="#1f3b6e" roughness={0.6} />
      </mesh>
    </group>
  )
}

/** A thick square floor cushion (a sit-down spot at the card table). */
export function FloorCushion({ color = '#d9c7a6' }: { color?: string }) {
  return (
    <group>
      <RoundedBox args={[0.5, 0.12, 0.5]} radius={0.05} smoothness={4} position={[0, 0.06, 0]} castShadow receiveShadow>
        <meshStandardMaterial color={color} roughness={1} />
      </RoundedBox>
      {/* the tufted button in the middle */}
      <mesh position={[0, 0.118, 0]}>
        <cylinderGeometry args={[0.018, 0.018, 0.01, 12]} />
        <meshStandardMaterial color="#a8916a" roughness={1} />
      </mesh>
    </group>
  )
}

/** A stack of board-game boxes on the floor, each a little off-square, with a pale band round the lid. */
export function BoardGames() {
  const boxes: { w: number; d: number; h: number; c: string; yaw: number }[] = [
    { w: 0.4, d: 0.4, h: 0.075, c: '#2e6b5e', yaw: 0 },
    { w: 0.37, d: 0.26, h: 0.065, c: '#b8261b', yaw: 0.12 },
    { w: 0.3, d: 0.3, h: 0.07, c: '#f2b632', yaw: -0.18 },
    { w: 0.27, d: 0.18, h: 0.05, c: '#3a5a8a', yaw: 0.3 },
  ]
  let y = 0
  return (
    <group>
      {boxes.map((b, i) => {
        const at = y
        y += b.h
        return (
          <group key={i} position={[0, at, 0]} rotation={[0, b.yaw, 0]}>
            <mesh position={[0, b.h / 2, 0]} castShadow receiveShadow>
              <boxGeometry args={[b.w, b.h, b.d]} />
              <meshStandardMaterial color={b.c} roughness={0.55} />
            </mesh>
            <mesh position={[0, b.h * 0.72, 0]}>
              <boxGeometry args={[b.w + 0.002, b.h * 0.16, b.d + 0.002]} />
              <meshStandardMaterial color="#efe6d6" roughness={0.6} />
            </mesh>
          </group>
        )
      })}
    </group>
  )
}

/* ---------- above the bed ---------- */

/** A floating oak shelf over the headboard: a few books, a small speaker and a framed photo. Origin =
 *  the wall at shelf height; x runs along the wall, +z comes out of it. */
export function WallShelf() {
  const books = [
    { w: 0.035, h: 0.2, c: '#2e6b5e' },
    { w: 0.03, h: 0.22, c: '#d9d2c2' },
    { w: 0.04, h: 0.18, c: '#b8261b' },
    { w: 0.028, h: 0.21, c: '#3a5a8a' },
  ]
  let x = -0.4
  return (
    <group>
      <mesh position={[0, 0, 0.1]} castShadow receiveShadow>
        <boxGeometry args={[0.9, 0.03, 0.2]} />
        <meshStandardMaterial map={wood()} color="#c9a37a" />
      </mesh>
      {books.map((b, i) => {
        const at = x + b.w / 2
        x += b.w + 0.003
        return (
          <mesh key={i} position={[at, 0.015 + b.h / 2, 0.1]} castShadow>
            <boxGeometry args={[b.w, b.h, 0.15]} />
            <meshStandardMaterial color={b.c} roughness={0.8} />
          </mesh>
        )
      })}
      {/* one more lying flat as a bookend */}
      <mesh position={[-0.2, 0.03, 0.1]} rotation={[0, 0.15, 0]} castShadow>
        <boxGeometry args={[0.15, 0.03, 0.2]} />
        <meshStandardMaterial color="#f2b632" roughness={0.8} />
      </mesh>
      {/* a little speaker */}
      <RoundedBox args={[0.11, 0.16, 0.1]} radius={0.015} position={[0.05, 0.095, 0.1]} castShadow>
        <meshStandardMaterial color="#2a2a2a" roughness={0.7} />
      </RoundedBox>
      <mesh position={[0.05, 0.08, 0.151]}>
        <circleGeometry args={[0.035, 24]} />
        <meshStandardMaterial color="#141414" roughness={0.9} />
      </mesh>
      {/* a framed photo leaning on the wall: dusk over the hills */}
      <group position={[0.28, 0.015, 0.06]} rotation={[-0.12, -0.08, 0]}>
        <mesh position={[0, 0.13, 0]} castShadow>
          <boxGeometry args={[0.2, 0.26, 0.015]} />
          <meshStandardMaterial color="#1f1a16" roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.15, 0.008]}>
          <planeGeometry args={[0.15, 0.13]} />
          <meshStandardMaterial color="#e8a36a" roughness={0.8} />
        </mesh>
        <mesh position={[0, 0.105, 0.009]}>
          <planeGeometry args={[0.15, 0.06]} />
          <meshStandardMaterial color="#4a5a7a" roughness={0.8} />
        </mesh>
        <mesh position={[0, 0.13, 0.0085]}>
          <planeGeometry args={[0.17, 0.21]} />
          <meshStandardMaterial color="#f3eee4" roughness={0.9} />
        </mesh>
      </group>
      {/* two hidden brackets */}
      {[-0.32, 0.32].map((bx) => (
        <mesh key={bx} position={[bx, -0.03, 0.06]}>
          <boxGeometry args={[0.02, 0.04, 0.12]} />
          <meshStandardMaterial color="#1d1a17" metalness={0.6} roughness={0.4} />
        </mesh>
      ))}
    </group>
  )
}

/** A small mushroom lamp for the nightstand. Its shade glows at night (`emit_readlamp`). */
export function ReadingLamp({ lit }: { lit: boolean }) {
  return (
    <group>
      <mesh position={[0, 0.01, 0]} castShadow>
        <cylinderGeometry args={[0.06, 0.065, 0.02, 24]} />
        <meshStandardMaterial color="#e9e2d4" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.11, 0]} castShadow>
        <cylinderGeometry args={[0.012, 0.012, 0.2, 10]} />
        <meshStandardMaterial color="#e9e2d4" roughness={0.5} />
      </mesh>
      <mesh name="emit_readlamp" position={[0, 0.2, 0]} castShadow>
        <sphereGeometry args={[0.1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#f4ecdc" roughness={0.6} side={THREE.DoubleSide} emissive="#ffcf8a" emissiveIntensity={lit ? 1.6 : 0} />
      </mesh>
      {lit && <pointLight position={[0, 0.17, 0]} intensity={0.8} distance={2.2} decay={1.6} color="#ffcf8a" />}
    </group>
  )
}

/* ---------- more for the game corner ---------- */

/** A tall arc floor lamp: a heavy round base, a steel arc and a dome shade hanging out over the seat.
 *  The arc reaches along +z; the inside of the shade glows at night (`emit_arclamp`). */
export function ArcLamp({ lit }: { lit: boolean }) {
  const REACH = 0.75
  const TOP = 1.9
  const { arc, tip } = useMemo(() => {
    const curve = new THREE.CubicBezierCurve3(
      new THREE.Vector3(0, 0.05, 0),
      new THREE.Vector3(0, TOP + 0.25, -0.05),
      new THREE.Vector3(0, TOP + 0.2, REACH * 0.6),
      new THREE.Vector3(0, TOP - 0.1, REACH),
    )
    return { arc: new THREE.TubeGeometry(curve, 48, 0.011, 8), tip: curve.getPoint(1) }
  }, [])
  return (
    <group>
      <mesh position={[0, 0.03, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.15, 0.16, 0.06, 32]} />
        <meshStandardMaterial color="#ece8e1" roughness={0.25} />
      </mesh>
      <mesh geometry={arc} castShadow>
        <meshStandardMaterial color="#b9b6b0" metalness={0.85} roughness={0.25} />
      </mesh>
      <group position={tip.toArray()}>
        <mesh position={[0, -0.09, 0]} castShadow>
          <sphereGeometry args={[0.17, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color="#1f2a24" roughness={0.5} side={THREE.DoubleSide} />
        </mesh>
        <mesh name="emit_arclamp" position={[0, -0.085, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.13, 28]} />
          <meshStandardMaterial color="#f6efe2" emissive="#ffcf8a" emissiveIntensity={lit ? 2.2 : 0} side={THREE.DoubleSide} />
        </mesh>
        {lit && <pointLight position={[0, -0.2, 0]} intensity={2.2} distance={3.2} decay={1.6} color="#ffcf8a" />}
      </group>
    </group>
  )
}

/** A low open shelf (two cubbies) full of board games: some standing on their sides like books,
 *  some stacked, a dice cup on top. Origin = floor at the back; the open side faces +z. */
export function GameShelf() {
  const W = 0.9
  const H = 0.56
  const D = 0.34
  const T = 0.025
  const panels: [number, number, number, number, number, number][] = [
    [0, H - T / 2, D / 2, W, T, D], // top
    [0, T / 2 + 0.04, D / 2, W, T, D], // bottom
    [-W / 2 + T / 2, H / 2, D / 2, T, H, D], // sides
    [W / 2 - T / 2, H / 2, D / 2, T, H, D],
    [0, H / 2 + 0.02, D / 2, T, H - 0.04, D], // divider
    [0, H / 2, T / 2, W, H, T], // back
  ]
  const standing = ['#2e6b5e', '#f2b632', '#6b4a7a', '#b8261b', '#3a5a8a', '#d9d2c2', '#c4683f']
  const stacked = [
    { w: 0.36, d: 0.28, h: 0.07, c: '#3a5a8a', yaw: 0.04 },
    { w: 0.32, d: 0.26, h: 0.06, c: '#efe6d6', yaw: -0.08 },
    { w: 0.3, d: 0.22, h: 0.055, c: '#b8261b', yaw: 0.1 },
  ]
  let sy = 0.04 + T
  return (
    <group>
      {panels.map(([x, y, z, w, h, d], i) => (
        <mesh key={i} position={[x, y, z]} castShadow receiveShadow>
          <boxGeometry args={[w, h, d]} />
          <meshStandardMaterial map={wood()} color="#e2d3bd" />
        </mesh>
      ))}
      {/* left cubby: boxes on their edges, spines out */}
      {standing.map((c, i) => (
        <mesh key={i} position={[-W / 2 + T + 0.04 + i * 0.052, 0.065 + 0.17, D / 2 + 0.01]} rotation={[0, 0, i === 6 ? 0.18 : 0]} castShadow>
          <boxGeometry args={[0.048, 0.34, 0.28]} />
          <meshStandardMaterial color={c} roughness={0.55} />
        </mesh>
      ))}
      {/* right cubby: a stack */}
      {stacked.map((b, i) => {
        const at = sy
        sy += b.h
        return (
          <mesh key={i} position={[W / 4, at + b.h / 2, D / 2 + 0.01]} rotation={[0, b.yaw, 0]} castShadow>
            <boxGeometry args={[b.w, b.h, b.d]} />
            <meshStandardMaterial color={b.c} roughness={0.55} />
          </mesh>
        )
      })}
      {/* on top: a leather dice cup with two dice beside it */}
      <mesh position={[0.25, H + 0.05, D / 2]} castShadow>
        <cylinderGeometry args={[0.04, 0.035, 0.1, 20]} />
        <meshStandardMaterial color="#5b3a22" roughness={0.7} />
      </mesh>
      {[[0.33, 0.04, 0.3], [0.36, 0.1, -0.5]].map(([x, z, yaw], i) => (
        <mesh key={i} position={[x, H + 0.009, D / 2 + z]} rotation={[0, yaw, 0]} castShadow>
          <boxGeometry args={[0.018, 0.018, 0.018]} />
          <meshStandardMaterial color="#f6f2ea" roughness={0.4} />
        </mesh>
      ))}
    </group>
  )
}

/* ---------- lived-in touches ---------- */

/** An electric stand fan (every Filipino bedroom has one): round base, pole, and a caged head facing +z. */
export function StandFan() {
  const guard = useMemo(() => {
    const parts: THREE.BufferGeometry[] = []
    for (const [r, z] of [[0.2, 0.06], [0.2, -0.06], [0.13, 0.075], [0.06, 0.08]] as const) {
      const g = new THREE.TorusGeometry(r, 0.004, 6, 48)
      g.translate(0, 0, z)
      parts.push(g)
    }
    for (let i = 0; i < 16; i++) {
      // spokes from the centre out to the rim, front and back
      for (const side of [1, -1]) {
        const g = new THREE.CylinderGeometry(0.0025, 0.0025, 0.2, 4)
        g.translate(0, 0.1, 0)
        g.rotateX(side * 0.22)
        g.rotateZ((i / 16) * Math.PI * 2)
        g.translate(0, 0, side * 0.065 * 1.2)
        parts.push(g)
      }
    }
    return merged(parts)
  }, [])
  const blades = useMemo(() => {
    const parts: THREE.BufferGeometry[] = []
    for (let i = 0; i < 3; i++) {
      const g = new THREE.SphereGeometry(1, 12, 6)
      g.scale(0.07, 0.15, 0.008)
      g.translate(0, 0.1, 0)
      g.rotateY(0.25)
      g.rotateZ((i / 3) * Math.PI * 2)
      parts.push(g)
    }
    return merged(parts)
  }, [])
  return (
    <group>
      <mesh position={[0, 0.02, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.17, 0.18, 0.04, 32]} />
        <meshStandardMaterial color="#e9e5dc" roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.5, 0]} castShadow>
        <cylinderGeometry args={[0.014, 0.014, 0.94, 10]} />
        <meshStandardMaterial color="#d8d4cb" roughness={0.35} metalness={0.3} />
      </mesh>
      <group position={[0, 1.02, 0]} rotation={[-0.12, 0, 0]}>
        <mesh position={[0, 0, -0.11]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.055, 0.065, 0.12, 20]} />
          <meshStandardMaterial color="#e9e5dc" roughness={0.4} />
        </mesh>
        <mesh geometry={guard} castShadow>
          <meshStandardMaterial color="#e9e5dc" roughness={0.4} metalness={0.3} />
        </mesh>
        <mesh geometry={blades} castShadow>
          <meshStandardMaterial color="#8fb7c9" roughness={0.3} transparent opacity={0.85} />
        </mesh>
        <mesh position={[0, 0, 0.012]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.03, 0.03, 0.03, 16]} />
          <meshStandardMaterial color="#e9e5dc" roughness={0.4} />
        </mesh>
      </group>
    </group>
  )
}

/** A pair of classic Crocs clogs kicked off slightly apart beside the bed. */
export function Tsinelas() {
  const pair: [number, number, number][] = [[-0.07, 0, 0.14], [0.08, 0.04, -0.22]]
  return (
    <group>
      {pair.map(([x, z, yaw], i) => (
        <group key={i} position={[x, 0, z]} rotation={[0, yaw, 0]}>
          <RoundedBox args={[0.105, 0.028, 0.26]} radius={0.013} position={[0, 0.014, 0]} castShadow receiveShadow>
            <meshStandardMaterial color="#dfe3e8" roughness={0.72} />
          </RoundedBox>
          <RoundedBox args={[0.10, 0.052, 0.145]} radius={0.024} position={[0, 0.036, 0.052]} castShadow receiveShadow>
            <meshStandardMaterial color="#dfe3e8" roughness={0.72} />
          </RoundedBox>
          <mesh position={[0, 0.044, -0.05]} rotation={[Math.PI / 2.2, 0, 0]}>
            <torusGeometry args={[0.052, 0.008, 6, 20, Math.PI]} />
            <meshStandardMaterial color="#dfe3e8" roughness={0.7} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

/** A school backpack slumped on the floor, its front pocket and top handle facing +z. */
export function Backpack() {
  return (
    <group rotation={[-0.12, 0, 0]}>
      <RoundedBox args={[0.3, 0.4, 0.17]} radius={0.06} smoothness={4} position={[0, 0.2, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#3d4a3a" roughness={0.9} />
      </RoundedBox>
      <RoundedBox args={[0.22, 0.16, 0.06]} radius={0.025} smoothness={3} position={[0, 0.12, 0.095]} castShadow>
        <meshStandardMaterial color="#344030" roughness={0.9} />
      </RoundedBox>
      <mesh position={[0, 0.41, -0.01]} rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[0.035, 0.008, 6, 16, Math.PI]} />
        <meshStandardMaterial color="#1d1a17" roughness={0.9} />
      </mesh>
      {[-0.08, 0.08].map((x) => (
        <mesh key={x} position={[x, 0.2, -0.095]} castShadow>
          <boxGeometry args={[0.045, 0.34, 0.02]} />
          <meshStandardMaterial color="#1d1a17" roughness={0.9} />
        </mesh>
      ))}
    </group>
  )
}

/** A woven laundry basket with a heap of clothes and a towel hanging over the rim. */
export function LaundryBasket() {
  return (
    <group>
      <mesh position={[0, 0.2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.2, 0.17, 0.4, 32, 1, true]} />
        <meshStandardMaterial map={wood()} color="#d8c39a" roughness={1} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0.01, 0]} receiveShadow>
        <cylinderGeometry args={[0.17, 0.17, 0.02, 32]} />
        <meshStandardMaterial color="#c7b088" roughness={1} />
      </mesh>
      <mesh position={[0, 0.38, 0]} scale={[1, 0.45, 1]} castShadow>
        <sphereGeometry args={[0.19, 20, 12]} />
        <meshStandardMaterial color="#e7e0d3" roughness={1} />
      </mesh>
      <mesh position={[0.06, 0.43, -0.05]} scale={[0.7, 0.35, 0.6]} castShadow>
        <sphereGeometry args={[0.15, 16, 10]} />
        <meshStandardMaterial color="#7a9bb3" roughness={1} />
      </mesh>
      {/* the towel over the rim */}
      <mesh position={[0.2, 0.3, 0]} rotation={[0, 0, -0.1]} castShadow>
        <boxGeometry args={[0.02, 0.24, 0.16]} />
        <meshStandardMaterial color="#c4683f" roughness={1} />
      </mesh>
    </group>
  )
}
