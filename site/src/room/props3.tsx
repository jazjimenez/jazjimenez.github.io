import { RoundedBox } from '@react-three/drei'
import { useMemo, type ReactNode } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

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
