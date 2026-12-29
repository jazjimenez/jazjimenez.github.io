import type { RoomExtraKey } from './Room'

export type SpotSpec = {
  id: 'window' | 'desk' | 'wall' | 'room'
  label: string
  pos: [number, number, number]
  yaw: number
  pitch: number
}

/**
 * Four physical vantage points inside the 6m × 6m room (x, z ∈ [-3, 3], y ∈ [0, 3]).
 * Moving between them genuinely shifts your perspective instead of staying bolted to one chair.
 */
export const SPOTS: readonly SpotSpec[] = [
  { id: 'window', label: 'Window', pos: [-0.82, 1.48, -1.05], yaw: 0.92, pitch: 0.08 },
  { id: 'desk', label: 'Desk', pos: [0.0, 1.22, -1.62], yaw: 0.0, pitch: -0.15 },
  { id: 'wall', label: 'Wall', pos: [1.35, 1.52, -0.78], yaw: -0.28, pitch: 0.0 },
  { id: 'room', label: 'Room', pos: [0.25, 1.56, 0.78], yaw: 0.42, pitch: -0.1 },
] as const

export const DEFAULT_SPOT = 1 // Desk

export type InspectPose = {
  pos: [number, number, number]
  target: [number, number, number]
}

/**
 * Curated close-up camera poses when clicking inspectable objects.
 * Slightly offset so the detail card on the right never hides the subject.
 */
export const INSPECT_POSES: Partial<Record<RoomExtraKey, InspectPose>> = {
  papers: { pos: [-0.46, 1.22, -1.84], target: [-0.52, 0.79, -2.35] },
  jeepney: { pos: [0.66, 1.02, -2.2], target: [0.58, 0.82, -2.84] },
  films: { pos: [2.15, 1.94, -1.05], target: [2.25, 1.96, -2.98] },
  music: { pos: [1.92, 1.16, -1.82], target: [2.26, 0.72, -2.65] },
  guitar: { pos: [-1.18, 1.1, 0.56], target: [-2.58, 0.62, 0.9] },
}

export type DiscoverableObject = {
  id: string
  name: string
  clue: string
  note: string
  /** World [x, y, z] in the room, used for the live floorplan map and aiming the gaze on click. */
  pos: [number, number, number]
  /** Best vantage index to observe this object from. */
  spot: number
}

export const DISCOVERABLES: readonly DiscoverableObject[] = [
  {
    id: 'monitor',
    name: 'Work screen',
    clue: 'Where the queries and projects live.',
    note: 'The big screen is for work — projects, résumé, and all the backend stuff.',
    pos: [0.08, 1.08, -2.8],
    spot: 1,
  },
  {
    id: 'laptop',
    name: 'The lab',
    clue: 'A smaller screen running Filipino NLP.',
    note: 'The MacBook is my lab. The Filipino NLP research lives in here.',
    pos: [-0.4, 0.98, -2.64],
    spot: 1,
  },
  {
    id: 'papers',
    name: 'Printed papers',
    clue: 'Stacked on the desk, ready for red ink.',
    note: 'Printed drafts under the lamp — easier to red-pen on paper than on screen.',
    pos: [-0.6, 0.78, -2.34],
    spot: 1,
  },
  {
    id: 'lamp',
    name: 'Desk lamp',
    clue: 'One switch for a late-night pool of light.',
    note: 'Late-night mode: just the desk lamp, the glowing screens, and the rain.',
    pos: [-0.78, 1.07, -2.65],
    spot: 1,
  },
  {
    id: 'jeepney',
    name: 'Mini jeepney',
    clue: 'King of the road, parked beside the mouse.',
    note: 'Sakay na — a tiny jeepney parked right next to the monitor.',
    pos: [0.5, 0.82, -2.85],
    spot: 1,
  },
  {
    id: 'cork',
    name: 'Corkboard',
    clue: 'Sticky notes and polaroids pinned by the window.',
    note: 'Notes to self, polaroids, and a movie ticket stub pinned over the desk.',
    pos: [-1.45, 1.85, -2.96],
    spot: 0,
  },
  {
    id: 'parol',
    name: 'Parol lantern',
    clue: 'A hanging star that flips day into night.',
    note: 'The parol switches Manila from bright afternoon to midnight.',
    pos: [-2.2, 2.39, -1.9],
    spot: 0,
  },
  {
    id: 'films',
    name: 'Top 4 films',
    clue: 'Four favourite posters, hung without frames.',
    note: 'Four films I won’t shut up about — taped straight onto the wall.',
    pos: [2.0, 2.0, -2.98],
    spot: 2,
  },
  {
    id: 'credentials',
    name: 'Certificates',
    clue: 'Framed and hung below the posters.',
    note: 'Published at TENCON and AWS-certified — framed and proud of it.',
    pos: [2.0, 1.22, -2.97],
    spot: 2,
  },
  {
    id: 'record',
    name: 'Record player',
    clue: 'Something warm that spins on the cabinet.',
    note: 'Spinning something warm on the cabinet while the queries run.',
    pos: [2.18, 0.72, -2.65],
    spot: 2,
  },
  {
    id: 'guitar',
    name: 'Acoustic guitar',
    clue: 'Six strings waiting quietly by the bed.',
    note: 'Six strings waiting by the bed for when the code compiles.',
    pos: [-2.58, 0.65, 0.79],
    spot: 3,
  },
] as const

/** Compute [yaw, pitch] to look from `from` toward `target` (three.js -Z forward convention). */
export function aimAngles(from: readonly [number, number, number], target: readonly [number, number, number]): { yaw: number; pitch: number } {
  const dx = target[0] - from[0]
  const dy = target[1] - from[1]
  const dz = target[2] - from[2]
  const horiz = Math.hypot(dx, dz) || 1e-4
  return {
    yaw: Math.atan2(-dx, -dz),
    pitch: Math.min(0.56, Math.max(-0.68, Math.atan2(dy, horiz))),
  }
}

/** Shortest-arc angular delta from `from` to `to` in [-PI, PI]. */
export function angleDelta(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2)
  if (d > Math.PI) d -= Math.PI * 2
  if (d < -Math.PI) d += Math.PI * 2
  return d
}

/**
 * Live camera telemetry updated directly by FirstPersonRig (no React state / zero re-renders).
 * The interactive KwartoMap subscribes only while open to animate the FOV wedge at 60fps.
 */
const camListeners = new Set<() => void>()
export const roomCamera = {
  x: SPOTS[DEFAULT_SPOT].pos[0],
  y: SPOTS[DEFAULT_SPOT].pos[1],
  z: SPOTS[DEFAULT_SPOT].pos[2],
  yaw: SPOTS[DEFAULT_SPOT].yaw,
  fov: 62,
  notify() {
    camListeners.forEach((fn) => fn())
  },
  subscribe(fn: () => void) {
    camListeners.add(fn)
    return () => {
      camListeners.delete(fn)
    }
  },
}

/** Shared pointer-drag guard so dragging 360° never triggers accidental clicks on 3D meshes. */
let lastDragEnd = 0
export function markDragged() {
  lastDragEnd = performance.now()
}
export function wasJustDragged() {
  return performance.now() - lastDragEnd < 180
}
