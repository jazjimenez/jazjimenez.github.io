import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { reducedMotion } from '../reducedMotion'
import { landingMotion } from './landingMotion'
import { SEAT_EYE } from './layout'
import { currentScreen, focusTargets, type FocusId, updatePortal } from './screenPortal'

/** The three places you can look from the chair: left (window), center (desk), right (records, books, bed). */
export const LOOK_YAWS = [1.3, 0, -1.3] as const
/** Head tilt per view: level at the window, down at the desk, a little down for records/books. */
const LOOK_PITCHES = [0.02, -0.16, 0.02] as const
export const CENTER_VIEW = 1
// Head movement uses critically damped springs (no fixed-length tweens): motion keeps its velocity
// when you change your mind mid-turn, starts and stops softly, and never overshoots.
const TURN_TIME = 0.3 // spring "smooth time" for turning between views (≈1 s to settle)
const GLANCE_TIME = 0.22 // …for the small glance that follows the cursor
const MOVE_TIME = 0.4 // …for moving the head back to the chair (after zooming in on something)
const EDGE = 0.86 // cursor this close to a side edge…
const EDGE_DWELL = 0.35 // …for this long (s) turns you that way
const SWIPE_PX = 50
const LEAN_SECONDS = 1.6 // chair → screen-fills-the-page

export type LaptopMode = 'seat' | 'entering' | 'inside' | 'leaving'
/** landing: third-person "dollhouse" view behind the welcome page · arriving: flying in · done: seated */
export type IntroMode = 'landing' | 'arriving' | 'done'

const ARRIVE_SECONDS = 2.6
// Opening shot: hold on the monitor, then one long, slow pull back out of the room to the welcome view.
const OPEN_HOLD = 0.6
const OPEN_SECONDS = 6
// Third-person view from outside the room (front-right, above), looking into the cutaway.
const LANDING_TARGET = new THREE.Vector3(-0.4, 0.9, -0.7)
const LANDING_OFFSET = new THREE.Vector3(6.2, 4.4, 6.6)
// The flight in arcs through this point (above the bed corner, inside the room).
const ARRIVE_VIA = new THREE.Vector3(1.6, 2.2, 1.4)
// On wide screens the welcome text sits on the left, so shift the room toward the right of the frame.
const LANDING_SHIFT = 0.17 // fraction of the view width
// Matches the stacked-layout media query in index.css: (max-width: 720px), (max-aspect-ratio: 19/20)
const isStackedViewport = (w: number, h: number) => w <= 720 || w / h < 0.95

/** Critically damped spring step (Game Programming Gems 4, "smooth damp"). Returns [value, velocity]. */
function damp(x: number, target: number, v: number, smoothTime: number, dt: number): [number, number] {
  const omega = 2 / smoothTime
  const k = omega * dt
  const decay = 1 / (1 + k + 0.48 * k * k + 0.235 * k * k * k)
  const change = x - target
  const temp = (v + omega * change) * dt
  return [target + (change + temp) * decay, (v - omega * temp) * decay]
}

const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

/**
 * First-person camera: you're sitting at the desk, and can look at three views (LOOK_YAWS).
 * - The view is controlled by `look` (0 left, 1 center, 2 right); turns between views are eased.
 * - Asks to turn (`onLookRequest(-1 | 1)`) when the cursor rests at a side edge, on ← / → keys,
 *   or on a horizontal swipe. The on-screen arrows in the UI change `look` directly.
 * - The cursor nudges your gaze a little within a view (like glancing).
 * - `entering`: one eased move from the chair to the screen while the real desktop is mapped onto
 *   the 3D screen and grows to fill the page (see screenPortal.ts). `leaving` plays it backwards.
 */
export default function FirstPersonRig({
  mode,
  onEntered,
  onLeft,
  look,
  onLookRequest,
  intro,
  onArrived,
  focus = null,
}: {
  /** Zoomed in on something from the chair (eased in/out; no turning or glancing meanwhile). */
  focus?: FocusId | null
  intro: IntroMode
  onArrived: () => void
  mode: LaptopMode
  onEntered: () => void
  onLeft: () => void
  look: number
  onLookRequest: (dir: -1 | 1) => void
}) {
  const { camera, gl, size, invalidate, get } = useThree()
  const yaw = useRef<number>(LOOK_YAWS[look])
  const basePitch = useRef<number>(LOOK_PITCHES[look])
  // spring state: velocities, the glance offsets, a smoothed frame time, and which mode ran last frame
  const m = useRef({ yawV: 0, pitchV: 0, gx: 0, gxV: 0, gy: 0, gyV: 0, dt: 1 / 60, idle: true, branch: '', devYaw: null as number | null })
  const posV = useMemo(() => new THREE.Vector3(), [])
  const pointer = useRef({ x: 0, y: 0, overCanvas: false, edgeSince: 0, edgeFired: false })
  const swipe = useRef<{ x: number; done: boolean } | null>(null)
  const landingTime = useRef(0)
  const hasLandingPose = useRef(false)
  const opening = useRef({ t: -1, fromPos: new THREE.Vector3(), fromLook: new THREE.Vector3() })
  const pitchOffset = useRef(0)
  const lean = useRef({ t: 0, done: false, haveSeat: false })
  const arrive = useRef({ t: 0, done: false, fromPos: new THREE.Vector3(), fromQ: new THREE.Quaternion() })
  const request = useRef(onLookRequest)
  request.current = onLookRequest
  const tmp = useMemo(
    () => ({
      look: new THREE.Vector3(),
      m: new THREE.Matrix4(),
      q: new THREE.Quaternion(),
      seatPos: new THREE.Vector3(),
      seatQ: new THREE.Quaternion(),
      endPos: new THREE.Vector3(),
      endQ: new THREE.Quaternion(),
      center: new THREE.Vector3(),
      normal: new THREE.Vector3(),
      scale: new THREE.Vector3(),
    }),
    [],
  )

  // Wider lens on portrait phones so the desk still fits.
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera
    cam.fov = size.width / size.height < 0.8 ? 78 : 62
    cam.updateProjectionMatrix()
    invalidate()
  }, [camera, size.width, size.height, invalidate])

  // Landing pose: back far enough that the whole room fits the space beside the welcome text
  // (side-by-side) or above it (stacked). The room spans about 0.95 of the view height at k = 1.
  const landingPos = useRef(new THREE.Vector3())
  const landingPose = () => {
    const w = size.width
    const h = size.height
    let k = 1.4
    if (!isStackedViewport(w, h)) {
      const occupied = landingMotion.textRight > 0 ? landingMotion.textRight : w * 0.38
      const free = Math.max(w * 0.42, w - occupied)
      k = Math.min(2.35, Math.max(1.1, (0.98 * h) / (0.82 * free)))
    } else {
      k = Math.min(2.05, Math.max(1.38, (0.95 * h) / (0.82 * w)))
    }
    return landingPos.current.copy(LANDING_TARGET).addScaledVector(LANDING_OFFSET, k)
  }

  useEffect(() => {
    if (intro !== 'landing') landingMotion.opening = false
    if (intro === 'arriving') {
      // If we flew in straight from the simple version before a landing frame ever drew, start
      // from the outside dollhouse pose rather than the canvas's initial chair position.
      if (!hasLandingPose.current) {
        camera.position.copy(landingPose())
        camera.lookAt(LANDING_TARGET)
        lensShift(1)
      }
      // fly in from exactly where the camera is (mid-drift), so there's no jump
      arrive.current.fromPos.copy(camera.position)
      arrive.current.fromQ.copy(camera.quaternion)
      arrive.current.t = 0
      arrive.current.done = false
      yaw.current = LOOK_YAWS[look]
      basePitch.current = LOOK_PITCHES[look]
    }
    invalidate()
  }, [intro]) // eslint-disable-line react-hooks/exhaustive-deps

  // The springs head for the new view on the next frame.
  useEffect(() => {
    m.current.devYaw = null
    invalidate()
  }, [look, invalidate])

  // Pose to return to (where you were looking from the chair).
  const seatPose = () => {
    const y = yaw.current
    const pitch = basePitch.current - pitchOffset.current
    tmp.seatPos.copy(SEAT_EYE)
    tmp.look.set(SEAT_EYE.x - Math.sin(y) * Math.cos(pitch), SEAT_EYE.y + Math.sin(pitch), SEAT_EYE.z - Math.cos(y) * Math.cos(pitch))
    tmp.m.lookAt(tmp.seatPos, tmp.look, camera.up)
    tmp.seatQ.setFromRotationMatrix(tmp.m)
  }

  useEffect(() => {
    const l = lean.current
    if (mode === 'entering') {
      // Start from exactly where the camera is now (including any glance), so there's no jump.
      tmp.seatPos.copy(camera.position)
      tmp.seatQ.copy(camera.quaternion)
      l.haveSeat = true
      l.t = 0
    } else if (mode === 'leaving') {
      if (!l.haveSeat) seatPose() // arrived via the #laptop link: go back to the default seat view
      l.t = 1
    } else if (mode === 'inside') l.t = 1
    else l.t = 0
    l.done = false
    invalidate()
  }, [mode, invalidate, camera]) // eslint-disable-line react-hooks/exhaustive-deps

  /** Where the camera ends up: square on to the screen, the screen exactly fitting the view. */
  const screenPose = () => {
    const scr = currentScreen()
    if (!scr) return false
    const mesh = scr.mesh
    mesh.updateWorldMatrix(true, false)
    mesh.getWorldPosition(tmp.center)
    mesh.getWorldScale(tmp.scale)
    tmp.normal.set(0, 0, 1).transformDirection(mesh.matrixWorld)
    const cam = camera as THREE.PerspectiveCamera
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2))
    const aspect = size.width / size.height
    const d = Math.max((scr.h * tmp.scale.y) / (2 * tanHalf), (scr.w * tmp.scale.x) / (2 * tanHalf * aspect))
    tmp.endPos.copy(tmp.center).addScaledVector(tmp.normal, d)
    tmp.m.lookAt(tmp.endPos, tmp.center, camera.up)
    tmp.endQ.setFromRotationMatrix(tmp.m)
    return true
  }

  /** Square on to a focus target, fitted to the view with a little margin. */
  const focusPose = (id: FocusId) => {
    const t = focusTargets[id]
    if (!t.mesh) return false
    t.mesh.updateWorldMatrix(true, false)
    t.mesh.getWorldPosition(tmp.center)
    t.mesh.getWorldScale(tmp.scale)
    tmp.normal.set(0, 0, 1).transformDirection(t.mesh.matrixWorld)
    const cam = camera as THREE.PerspectiveCamera
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2))
    const aspect = size.width / size.height
    const d = 1.12 * Math.max((t.h * tmp.scale.y) / (2 * tanHalf), (t.w * tmp.scale.x) / (2 * tanHalf * aspect))
    tmp.endPos.copy(tmp.center).addScaledVector(tmp.normal, d)
    tmp.m.lookAt(tmp.endPos, tmp.center, camera.up)
    tmp.endQ.setFromRotationMatrix(tmp.m)
    return true
  }

  useEffect(() => invalidate(), [focus, invalidate])

  useEffect(() => {
    landingMotion.wake = invalidate
    return () => void (landingMotion.wake = null)
  }, [invalidate])

  // Dev-only handle for inspecting views from the console: __room.look(yaw, pitch)
  useEffect(() => {
    if (!import.meta.env.DEV) return
    ;(window as unknown as { __room: unknown }).__room = {
      look: (y: number, p = 0) => {
        yaw.current = y
        m.current.devYaw = y
        pitchOffset.current = p
        invalidate()
      },
      frames: () => gl.info.render.frame,
      rig: () => ({ ...m.current, yaw: yaw.current, pitch: basePitch.current, pos: camera.position.toArray() }),
      store: get,
      exportScene: async () => (await import('./devExport')).exportRoomScene(get().scene),
    }
  }, [invalidate, gl, get])

  useEffect(() => {
    const el = gl.domElement
    const onMove = (e: PointerEvent) => {
      const p = pointer.current
      p.x = (e.clientX / window.innerWidth) * 2 - 1
      p.y = (e.clientY / window.innerHeight) * 2 - 1
      // Only react when the cursor is over the room itself, not over buttons/panels.
      p.overCanvas = e.target === el && e.pointerType === 'mouse'
      if (Math.abs(p.x) < EDGE || !p.overCanvas) {
        p.edgeSince = 0
        p.edgeFired = false
      } else if (!p.edgeSince) p.edgeSince = performance.now()
      if (swipe.current && !swipe.current.done && Math.abs(e.clientX - swipe.current.x) > SWIPE_PX) {
        // swipe left → look right (like dragging the world), swipe right → look left
        request.current(e.clientX < swipe.current.x ? 1 : -1)
        swipe.current.done = true
      }
      invalidate() // the gaze follows the cursor, so draw a frame
    }
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' && e.target === el) swipe.current = { x: e.clientX, done: false }
    }
    const onUp = () => (swipe.current = null)
    const onLeave = () => {
      pointer.current.overCanvas = false
      pointer.current.edgeSince = 0
      invalidate()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return
      if (e.key === 'ArrowLeft') request.current(-1)
      else if (e.key === 'ArrowRight') request.current(1)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    document.documentElement.addEventListener('pointerleave', onLeave)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      document.documentElement.removeEventListener('pointerleave', onLeave)
      window.removeEventListener('keydown', onKey)
    }
  }, [gl, invalidate])

  /** Lens shift (0..1 of LANDING_SHIFT); eased to 0 during the flight so there's no jump. */
  const lensShift = (amount: number) => {
    const cam = camera as THREE.PerspectiveCamera
    const w = size.width
    const h = size.height
    const stacked = isStackedViewport(w, h)
    // side-by-side: centre the room in the free space right of the text (its centre is textRight / 2 right of middle)
    // stacked: shift the room cleanly above the bottom poster + text row
    const shift = landingMotion.textRight > 0 ? landingMotion.textRight / 2 : w * LANDING_SHIFT
    const sx = !stacked ? -amount * shift : 0
    const sy = stacked ? h * amount * 0.21 : 0
    if (Math.abs(sx) + Math.abs(sy) > 0.5) cam.setViewOffset(w, h, sx, sy, w, h)
    else if (cam.view?.enabled) cam.clearViewOffset()
  }

  useFrame((state, rawDt) => {
    // Frame pacing: the first frame after the room sat idle carries the whole idle gap in its dt,
    // which would make every movement start with a jump. Treat it as one normal frame, and smooth
    // the frame time after that so small timing jitter doesn't show up as uneven motion.
    const ms = m.current
    if (ms.idle) {
      ms.idle = false
      ms.dt = 1 / 60
    } else ms.dt += (Math.min(rawDt, 1 / 20) - ms.dt) * 0.3
    const dt = ms.dt
    const p = pointer.current
    const settled = () => (ms.idle = true) // nothing left to animate: next frame starts fresh
    // Reduced motion: no drift or glance, cut the fly-in, and make every other move short and direct.
    const calm = reducedMotion()

    // ---- leaning in / out: one continuous, eased move ----
    if (mode === 'entering' || mode === 'leaving') {
      ms.branch = 'lean'
      const l = lean.current
      if (!screenPose()) return
      l.t = THREE.MathUtils.clamp(l.t + ((mode === 'entering' ? 1 : -1) * dt) / (calm ? 0.25 : LEAN_SECONDS), 0, 1)
      const e = easeInOutCubic(l.t)
      camera.position.lerpVectors(tmp.seatPos, tmp.endPos, e)
      camera.quaternion.slerpQuaternions(tmp.seatQ, tmp.endQ, e)
      camera.updateMatrixWorld()
      updatePortal(l.t, camera, size.width, size.height)
      state.invalidate()
      if (!l.done && mode === 'entering' && l.t >= 1) {
        l.done = true
        onEntered()
      } else if (!l.done && mode === 'leaving' && l.t <= 0) {
        l.done = true
        onLeft()
      }
      return
    }
    if (mode === 'inside') {
      ms.branch = 'inside'
      return void settled()
    }

    // ---- welcome page: slow drift around the dollhouse view ----
    if (intro === 'landing') {
      ms.branch = 'landing'
      // scrolling to the simple version: hold still and stop drawing (no React re-render needed)
      if (landingMotion.paused) return void settled()
      // own clock (dt is clamped), so pausing the room while you scroll doesn't make the drift jump
      const t = calm || landingMotion.opening ? 0 : (landingTime.current += dt)
      const drift = Math.sin(t * 0.18) * 0.35
      tmp.look.copy(landingPose()).sub(LANDING_TARGET).applyAxisAngle(camera.up, drift).add(LANDING_TARGET)
      tmp.look.y += Math.sin(t * 0.23) * 0.15
      camera.position.copy(tmp.look)
      camera.lookAt(LANDING_TARGET)
      hasLandingPose.current = true
      // Opening shot: from square on to the monitor, pull back to exactly the pose the drift starts at.
      if (landingMotion.opening && !calm) {
        const o = opening.current
        if (o.t < 0) {
          if (!screenPose()) return void state.invalidate() // the monitor isn't mounted yet
          o.fromPos.copy(tmp.endPos)
          o.fromLook.copy(tmp.center)
          o.t = 0
        }
        o.t = Math.min(1, o.t + dt / (OPEN_HOLD + OPEN_SECONDS))
        const s = Math.max(0, (o.t * (OPEN_HOLD + OPEN_SECONDS) - OPEN_HOLD) / OPEN_SECONDS)
        // a gentle sine ease: slow off the screen, an even glide through the room, a long soft landing
        const e = (1 - Math.cos(Math.PI * s)) / 2
        // the gaze stays on the monitor a little longer than the camera does, then swings to the room
        const g = easeInOutCubic(Math.min(1, Math.max(0, (s - 0.08) / 0.92)))
        camera.position.lerpVectors(o.fromPos, tmp.look, e)
        tmp.center.lerpVectors(o.fromLook, LANDING_TARGET, g)
        camera.lookAt(tmp.center)
        lensShift(e)
        state.invalidate()
        if (o.t >= 1) landingMotion.opening = false
        return
      }
      lensShift(1)
      if (calm) return void settled() // one still frame
      state.invalidate()
      return
    }

    // ---- "Enter the room": one curved, eased flight into the chair ----
    if (intro === 'arriving') {
      ms.branch = 'arriving'
      const a = arrive.current
      a.t = calm ? 1 : Math.min(1, a.t + dt / ARRIVE_SECONDS)
      const e = easeInOutCubic(a.t)
      seatPose()
      // quadratic Bézier from the outside view, via a point inside the room, to the seat
      const u = 1 - e
      camera.position
        .copy(a.fromPos)
        .multiplyScalar(u * u)
        .addScaledVector(ARRIVE_VIA, 2 * u * e)
        .addScaledVector(tmp.seatPos, e * e)
      camera.quaternion.slerpQuaternions(a.fromQ, tmp.seatQ, easeInOutCubic(Math.min(1, a.t * 1.15)))
      lensShift(1 - easeInOutCubic(Math.min(1, a.t * 1.6)))
      state.invalidate()
      if (a.t >= 1 && !a.done) {
        a.done = true
        onArrived()
      }
      return
    }

    // ---- zoomed in on something (the corkboard): ease over, hold still ----
    if (focus && focusPose(focus)) {
      if (ms.branch !== 'focus') posV.set(0, 0, 0)
      ms.branch = 'focus'
      p.edgeSince = 0
      for (const ax of ['x', 'y', 'z'] as const) [camera.position[ax], posV[ax]] = damp(camera.position[ax], tmp.endPos[ax], posV[ax], calm ? 0.08 : 0.45, dt)
      camera.quaternion.slerp(tmp.endQ, 1 - Math.exp(-dt * 5))
      const posDone = camera.position.distanceToSquared(tmp.endPos) < 1e-7 && posV.lengthSq() < 1e-6
      const rotDone = camera.quaternion.angleTo(tmp.endQ) < 1e-3
      if (posDone && rotDone) {
        camera.position.copy(tmp.endPos)
        camera.quaternion.copy(tmp.endQ)
        return void settled()
      }
      state.invalidate()
      return
    }

    // Coming back to the chair from anything else (zoom, screen, flight in): pick the springs up
    // from wherever the camera is pointing now, so the hand-over is seamless.
    if (ms.branch !== 'seat') {
      if (ms.branch === '') {
        // first frame of all (opened straight into the room): start at the view, don't swing to it
        yaw.current = LOOK_YAWS[look]
        basePitch.current = LOOK_PITCHES[look]
        camera.position.copy(SEAT_EYE)
      } else {
        tmp.normal.set(0, 0, -1).applyQuaternion(camera.quaternion)
        yaw.current = Math.atan2(-tmp.normal.x, -tmp.normal.z)
        basePitch.current = Math.asin(THREE.MathUtils.clamp(tmp.normal.y, -1, 1)) + pitchOffset.current
      }
      ms.yawV = ms.pitchV = ms.gx = ms.gxV = ms.gy = ms.gyV = 0
      posV.set(0, 0, 0)
      ms.branch = 'seat'
    }

    // Resting the cursor at a side edge asks to turn that way (once per visit to the edge).
    const resting = p.edgeSince > 0 && !p.edgeFired
    if (resting && performance.now() - p.edgeSince > EDGE_DWELL * 1000) {
      p.edgeFired = true
      request.current(p.x < 0 ? -1 : 1)
    }

    // Turning between views, plus a small "glance" toward the cursor — all on springs.
    const yawT = ms.devYaw ?? LOOK_YAWS[look]
    const pitchT = LOOK_PITCHES[look]
    const gxT = p.overCanvas && !calm ? THREE.MathUtils.clamp(p.x, -EDGE, EDGE) * 0.12 : 0
    const gyT = p.overCanvas && !calm ? p.y * 0.16 : 0
    ;[yaw.current, ms.yawV] = damp(yaw.current, yawT, ms.yawV, calm ? 0.06 : TURN_TIME, dt)
    ;[basePitch.current, ms.pitchV] = damp(basePitch.current, pitchT, ms.pitchV, calm ? 0.06 : TURN_TIME, dt)
    ;[ms.gx, ms.gxV] = damp(ms.gx, gxT, ms.gxV, GLANCE_TIME, dt)
    ;[ms.gy, ms.gyV] = damp(ms.gy, gyT, ms.gyV, GLANCE_TIME, dt)
    const eye = SEAT_EYE
    for (const ax of ['x', 'y', 'z'] as const) [camera.position[ax], posV[ax]] = damp(camera.position[ax], eye[ax], posV[ax], MOVE_TIME, dt)

    const y = yaw.current - ms.gx
    const pitch = THREE.MathUtils.clamp(basePitch.current - ms.gy - pitchOffset.current, -1.1, 0.9)
    tmp.look.set(-Math.sin(y) * Math.cos(pitch), Math.sin(pitch), -Math.cos(y) * Math.cos(pitch)).add(camera.position)
    camera.lookAt(tmp.look)

    // On-demand rendering: keep drawing only while something is still moving, then snap the last
    // hair of the way so float rounding can't keep it "settling" forever.
    const still =
      Math.abs(yaw.current - yawT) + Math.abs(basePitch.current - pitchT) + Math.abs(ms.gx - gxT) + Math.abs(ms.gy - gyT) < 2e-4 &&
      Math.abs(ms.yawV) + Math.abs(ms.pitchV) + Math.abs(ms.gxV) + Math.abs(ms.gyV) < 2e-3 &&
      camera.position.distanceToSquared(eye) < 1e-8
    if (still) {
      yaw.current = yawT
      basePitch.current = pitchT
      ms.gx = gxT
      ms.gy = gyT
      ms.yawV = ms.pitchV = ms.gxV = ms.gyV = 0
      camera.position.copy(eye)
      posV.set(0, 0, 0)
    }
    if (!still || resting) state.invalidate()
    else settled()
  })

  return null
}
