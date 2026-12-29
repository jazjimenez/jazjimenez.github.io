import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { reducedMotion } from '../reducedMotion'
import { landingMotion } from './landingMotion'
import { currentScreen, focusTargets, type FocusId, updatePortal } from './screenPortal'
import { aimAngles, angleDelta, DEFAULT_SPOT, type InspectPose, markDragged, roomCamera, SPOTS } from './vantages'

export const CENTER_VIEW = DEFAULT_SPOT

// Critically damped spring times (seconds): responsive, smooth, zero overshoot.
const TURN_TIME = 0.34 // gliding between spots or aiming at a clue
const DRAG_TIME = 0.075 // direct-feel drag-to-look with soft inertia
const GLANCE_TIME = 0.24 // subtle cursor parallax when resting
const MOVE_TIME = 0.42 // moving physically between spots / returning from inspect
const FOV_TIME = 0.22 // scroll-wheel zoom breathe
const DRAG_THRESHOLD_PX = 6
const LEAN_SECONDS = 1.6 // spot -> screen-fills-the-page

export type LaptopMode = 'seat' | 'entering' | 'inside' | 'leaving'
/** landing: third-person "dollhouse" view behind the welcome page · arriving: flying in · done: exploring */
export type IntroMode = 'landing' | 'arriving' | 'done'

export type AimRequest = { target: [number, number, number]; spot: number; seq: number }

const ARRIVE_SECONDS = 2.6
const OPEN_HOLD = 0.6
const OPEN_SECONDS = 6
const LANDING_TARGET = new THREE.Vector3(-0.4, 0.9, -0.7)
const LANDING_OFFSET = new THREE.Vector3(6.2, 4.4, 6.6)
const ARRIVE_VIA = new THREE.Vector3(1.6, 2.2, 1.4)
const LANDING_SHIFT = 0.17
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
 * Spatial first-person camera for the room:
 * - Four physical vantage points (`SPOTS`: Window, Desk, Wall, Room) that move your position & framing.
 * - Full 360° drag-to-look (mouse & touch) with soft spring inertia and scroll-wheel FOV zoom.
 * - Smooth per-object inspect poses (`inspectPose` + `focus`) when examining items up close.
 * - `entering`/`leaving` leans smoothly into the monitor or MacBook screen portal.
 */
export default function FirstPersonRig({
  mode,
  onEntered,
  onLeft,
  look,
  onLookRequest,
  onSpotSelect,
  onExplore,
  intro,
  onArrived,
  focus = null,
  inspectPose = null,
  aim = null,
}: {
  focus?: FocusId | null
  inspectPose?: InspectPose | null
  aim?: AimRequest | null
  intro: IntroMode
  onArrived: () => void
  mode: LaptopMode
  onEntered: () => void
  onLeft: () => void
  look: number
  onLookRequest: (dir: -1 | 1) => void
  onSpotSelect?: (spot: number) => void
  onExplore?: () => void
}) {
  const { camera, gl, size, invalidate, get } = useThree()
  const spotRef = useRef(look)
  spotRef.current = look
  const initialSpot = SPOTS[look] ?? SPOTS[DEFAULT_SPOT]

  const yaw = useRef<number>(initialSpot.yaw)
  const basePitch = useRef<number>(initialSpot.pitch)
  const targetYaw = useRef<number>(initialSpot.yaw)
  const targetPitch = useRef<number>(initialSpot.pitch)
  const fovOffset = useRef(0)
  const targetFovOffset = useRef(0)
  const fovV = useRef(0)

  const m = useRef({
    yawV: 0,
    pitchV: 0,
    gx: 0,
    gxV: 0,
    gy: 0,
    gyV: 0,
    dt: 1 / 60,
    idle: true,
    branch: '',
    dragging: false,
    devYaw: null as number | null,
  })
  const posV = useMemo(() => new THREE.Vector3(), [])
  const pointer = useRef({ x: 0, y: 0, overCanvas: false })
  const drag = useRef<{
    id: number
    startX: number
    startY: number
    lastX: number
    lastY: number
    moved: boolean
  } | null>(null)

  const landingTime = useRef(0)
  const hasLandingPose = useRef(false)
  const opening = useRef({ t: -1, fromPos: new THREE.Vector3(), fromLook: new THREE.Vector3() })
  const pitchOffset = useRef(0)
  const lean = useRef({ t: 0, done: false, haveSeat: false })
  const arrive = useRef({ t: 0, done: false, fromPos: new THREE.Vector3(), fromQ: new THREE.Quaternion() })
  const introRef = useRef(intro)
  introRef.current = intro
  const modeRef = useRef(mode)
  modeRef.current = mode
  const lockedRef = useRef(false)
  lockedRef.current = intro !== 'done' || mode !== 'seat' || !!focus || !!inspectPose

  const requestRef = useRef(onLookRequest)
  requestRef.current = onLookRequest
  const spotSelectRef = useRef(onSpotSelect)
  spotSelectRef.current = onSpotSelect
  const exploreRef = useRef(onExplore)
  exploreRef.current = onExplore

  const tmp = useMemo(
    () => ({
      look: new THREE.Vector3(),
      m: new THREE.Matrix4(),
      q: new THREE.Quaternion(),
      seatPos: new THREE.Vector3(),
      seatQ: new THREE.Quaternion(),
      endPos: new THREE.Vector3(),
      endQ: new THREE.Quaternion(),
      spotPos: new THREE.Vector3(),
      center: new THREE.Vector3(),
      normal: new THREE.Vector3(),
      scale: new THREE.Vector3(),
    }),
    [],
  )

  const baseFov = size.width / size.height < 0.8 ? 76 : 62

  // Update base FOV on resize.
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera
    cam.fov = baseFov + fovOffset.current
    cam.updateProjectionMatrix()
    invalidate()
  }, [camera, baseFov, invalidate])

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
      if (!hasLandingPose.current) {
        camera.position.copy(landingPose())
        camera.lookAt(LANDING_TARGET)
        lensShift(1)
      }
      arrive.current.fromPos.copy(camera.position)
      arrive.current.fromQ.copy(camera.quaternion)
      arrive.current.t = 0
      arrive.current.done = false
      const sp = SPOTS[look] ?? SPOTS[DEFAULT_SPOT]
      yaw.current = targetYaw.current = sp.yaw
      basePitch.current = targetPitch.current = sp.pitch
      fovOffset.current = targetFovOffset.current = 0
    }
    invalidate()
  }, [intro]) // eslint-disable-line react-hooks/exhaustive-deps

  // When switching spots, glide cleanly via shortest angular path to the new spot's framing.
  const lastAimSeq = useRef(-1)
  useEffect(() => {
    const sp = SPOTS[look] ?? SPOTS[DEFAULT_SPOT]
    m.current.devYaw = null
    if (!aim || aim.seq === lastAimSeq.current) {
      targetYaw.current = yaw.current + angleDelta(yaw.current, sp.yaw)
      targetPitch.current = sp.pitch
      targetFovOffset.current = 0
    }
    invalidate()
  }, [look, invalidate]) // eslint-disable-line react-hooks/exhaustive-deps

  // When clicking a clue on the Room Map, aim directly toward that object from its best vantage spot.
  useEffect(() => {
    if (!aim || aim.seq === lastAimSeq.current) return
    lastAimSeq.current = aim.seq
    const sp = SPOTS[aim.spot] ?? SPOTS[look] ?? SPOTS[DEFAULT_SPOT]
    const angles = aimAngles(sp.pos, aim.target)
    targetYaw.current = yaw.current + angleDelta(yaw.current, angles.yaw)
    targetPitch.current = angles.pitch
    targetFovOffset.current = 0
    invalidate()
  }, [aim, look, invalidate])

  const seatPose = () => {
    const sp = SPOTS[look] ?? SPOTS[DEFAULT_SPOT]
    const y = yaw.current
    const pitch = basePitch.current - pitchOffset.current
    tmp.seatPos.set(sp.pos[0], sp.pos[1], sp.pos[2])
    tmp.look.set(
      tmp.seatPos.x - Math.sin(y) * Math.cos(pitch),
      tmp.seatPos.y + Math.sin(pitch),
      tmp.seatPos.z - Math.cos(y) * Math.cos(pitch),
    )
    tmp.m.lookAt(tmp.seatPos, tmp.look, camera.up)
    tmp.seatQ.setFromRotationMatrix(tmp.m)
  }

  useEffect(() => {
    const l = lean.current
    if (mode === 'entering') {
      tmp.seatPos.copy(camera.position)
      tmp.seatQ.copy(camera.quaternion)
      l.haveSeat = true
      l.t = 0
    } else if (mode === 'leaving') {
      if (!l.haveSeat) seatPose()
      l.t = 1
    } else if (mode === 'inside') l.t = 1
    else l.t = 0
    l.done = false
    invalidate()
  }, [mode, invalidate, camera]) // eslint-disable-line react-hooks/exhaustive-deps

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

  const inspectPoseToTmp = (ip: InspectPose) => {
    tmp.endPos.set(ip.pos[0], ip.pos[1], ip.pos[2])
    tmp.center.set(ip.target[0], ip.target[1], ip.target[2])
    tmp.m.lookAt(tmp.endPos, tmp.center, camera.up)
    tmp.endQ.setFromRotationMatrix(tmp.m)
    return true
  }

  useEffect(() => invalidate(), [focus, inspectPose, invalidate])

  useEffect(() => {
    landingMotion.wake = invalidate
    return () => void (landingMotion.wake = null)
  }, [invalidate])

  // Dev-only handle
  useEffect(() => {
    if (!import.meta.env.DEV) return
    ;(window as unknown as { __room: unknown }).__room = {
      look: (y: number, p = 0) => {
        yaw.current = targetYaw.current = y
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

  // Free 360° drag-to-look (mouse + touch), scroll FOV zoom, and keyboard shortcuts
  useEffect(() => {
    const el = gl.domElement

    const onDown = (e: PointerEvent) => {
      if (e.target !== el || lockedRef.current) return
      if (e.pointerType === 'mouse' && e.button !== 0) return
      drag.current = {
        id: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        moved: false,
      }
    }

    const onMove = (e: PointerEvent) => {
      const p = pointer.current
      p.x = (e.clientX / window.innerWidth) * 2 - 1
      p.y = (e.clientY / window.innerHeight) * 2 - 1
      p.overCanvas = e.target === el && e.pointerType === 'mouse'

      const d = drag.current
      if (d && d.id === e.pointerId && !lockedRef.current) {
        const dxTotal = e.clientX - d.startX
        const dyTotal = e.clientY - d.startY
        if (!d.moved && Math.hypot(dxTotal, dyTotal) > DRAG_THRESHOLD_PX) {
          d.moved = true
          m.current.dragging = true
          el.classList.add('is-dragging')
          exploreRef.current?.()
        }
        if (d.moved) {
          const dx = e.clientX - d.lastX
          const dy = e.clientY - d.lastY
          // Dragging left turns view right (natural world-grab feel); full 360° yaw, clamped pitch.
          const sens = e.pointerType === 'touch' ? 0.0046 : 0.0036
          targetYaw.current += dx * sens
          targetPitch.current = THREE.MathUtils.clamp(targetPitch.current + dy * sens * 0.72, -0.72, 0.56)
        }
        d.lastX = e.clientX
        d.lastY = e.clientY
      }
      invalidate()
    }

    const endDrag = (e: PointerEvent) => {
      const d = drag.current
      if (!d || d.id !== e.pointerId) return
      if (d.moved) markDragged()
      drag.current = null
      m.current.dragging = false
      el.classList.remove('is-dragging')
      invalidate()
    }

    const onWheel = (e: WheelEvent) => {
      if (e.target !== el || lockedRef.current) return
      if (Math.abs(e.deltaY) < 1) return
      e.preventDefault()
      targetFovOffset.current = THREE.MathUtils.clamp(targetFovOffset.current + Math.sign(e.deltaY) * 2.4, -14, 10)
      exploreRef.current?.()
      invalidate()
    }

    const onLeave = () => {
      pointer.current.overCanvas = false
      invalidate()
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || lockedRef.current) return
      if ((e.target as HTMLElement)?.closest?.('input, textarea')) return
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        requestRef.current(-1)
        exploreRef.current?.()
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        requestRef.current(1)
        exploreRef.current?.()
      } else if (e.key >= '1' && e.key <= String(SPOTS.length)) {
        spotSelectRef.current?.(Number(e.key) - 1)
        exploreRef.current?.()
      }
    }

    window.addEventListener('pointerdown', onDown)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', endDrag)
    window.addEventListener('pointercancel', endDrag)
    el.addEventListener('wheel', onWheel, { passive: false })
    document.documentElement.addEventListener('pointerleave', onLeave)
    window.addEventListener('keydown', onKey)
    return () => {
      el.classList.remove('is-dragging')
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', endDrag)
      window.removeEventListener('pointercancel', endDrag)
      el.removeEventListener('wheel', onWheel)
      document.documentElement.removeEventListener('pointerleave', onLeave)
      window.removeEventListener('keydown', onKey)
    }
  }, [gl, invalidate])

  const lensShift = (amount: number) => {
    const cam = camera as THREE.PerspectiveCamera
    const w = size.width
    const h = size.height
    const stacked = isStackedViewport(w, h)
    const shift = landingMotion.textRight > 0 ? landingMotion.textRight / 2 : w * LANDING_SHIFT
    const sx = !stacked ? -amount * shift : 0
    const sy = stacked ? h * amount * 0.21 : 0
    if (Math.abs(sx) + Math.abs(sy) > 0.5) cam.setViewOffset(w, h, sx, sy, w, h)
    else if (cam.view?.enabled) cam.clearViewOffset()
  }

  useFrame((state, rawDt) => {
    const ms = m.current
    if (ms.idle) {
      ms.idle = false
      ms.dt = 1 / 60
    } else ms.dt += (Math.min(rawDt, 1 / 20) - ms.dt) * 0.3
    const dt = ms.dt
    const p = pointer.current
    const settled = () => (ms.idle = true)
    const calm = reducedMotion()
    const cam = camera as THREE.PerspectiveCamera

    // ---- leaning in / out of a computer screen ----
    if (mode === 'entering' || mode === 'leaving') {
      ms.branch = 'lean'
      const l = lean.current
      if (Math.abs(fovOffset.current) > 0.01) {
        fovOffset.current = targetFovOffset.current = 0
        cam.fov = baseFov
        cam.updateProjectionMatrix()
      }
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
      if (landingMotion.paused) return void settled()
      const t = calm || landingMotion.opening ? 0 : (landingTime.current += dt)
      const drift = Math.sin(t * 0.18) * 0.35
      tmp.look.copy(landingPose()).sub(LANDING_TARGET).applyAxisAngle(camera.up, drift).add(LANDING_TARGET)
      tmp.look.y += Math.sin(t * 0.23) * 0.15
      camera.position.copy(tmp.look)
      camera.lookAt(LANDING_TARGET)
      hasLandingPose.current = true
      if (landingMotion.opening && !calm) {
        const o = opening.current
        if (o.t < 0) {
          if (!screenPose()) return void state.invalidate()
          o.fromPos.copy(tmp.endPos)
          o.fromLook.copy(tmp.center)
          o.t = 0
        }
        o.t = Math.min(1, o.t + dt / (OPEN_HOLD + OPEN_SECONDS))
        const s = Math.max(0, (o.t * (OPEN_HOLD + OPEN_SECONDS) - OPEN_HOLD) / OPEN_SECONDS)
        const e = (1 - Math.cos(Math.PI * s)) / 2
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
      if (calm) return void settled()
      state.invalidate()
      return
    }

    // ---- "Enter room": curved flight into the starting spot ----
    if (intro === 'arriving') {
      ms.branch = 'arriving'
      const a = arrive.current
      a.t = calm ? 1 : Math.min(1, a.t + dt / ARRIVE_SECONDS)
      const e = easeInOutCubic(a.t)
      seatPose()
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

    const syncTelemetry = (currentYaw: number) => {
      roomCamera.x = camera.position.x
      roomCamera.y = camera.position.y
      roomCamera.z = camera.position.z
      roomCamera.yaw = currentYaw
      roomCamera.fov = cam.fov
      roomCamera.notify()
    }

    // ---- close-up focus (corkboard / certs) OR curated inspect framing (films / guitar / etc.) ----
    const hasFocus = !!(focus && focusPose(focus))
    const hasInspect = !hasFocus && !!(inspectPose && inspectPoseToTmp(inspectPose))
    if (hasFocus || hasInspect) {
      if (ms.branch !== 'focus') posV.set(0, 0, 0)
      ms.branch = 'focus'
      const smoothPos = calm ? 0.08 : 0.4
      for (const ax of ['x', 'y', 'z'] as const) {
        ;[camera.position[ax], posV[ax]] = damp(camera.position[ax], tmp.endPos[ax], posV[ax], smoothPos, dt)
      }
      camera.quaternion.slerp(tmp.endQ, 1 - Math.exp(-dt * (calm ? 24 : 5.5)))
      if (Math.abs(fovOffset.current) > 0.02) {
        ;[fovOffset.current, fovV.current] = damp(fovOffset.current, 0, fovV.current, FOV_TIME, dt)
        cam.fov = baseFov + fovOffset.current
        cam.updateProjectionMatrix()
      }
      tmp.normal.set(0, 0, -1).applyQuaternion(camera.quaternion)
      syncTelemetry(Math.atan2(-tmp.normal.x, -tmp.normal.z))
      const posDone = camera.position.distanceToSquared(tmp.endPos) < 1e-7 && posV.lengthSq() < 1e-6
      const rotDone = camera.quaternion.angleTo(tmp.endQ) < 1e-3 && Math.abs(fovOffset.current) < 0.05
      if (posDone && rotDone) {
        camera.position.copy(tmp.endPos)
        camera.quaternion.copy(tmp.endQ)
        fovOffset.current = 0
        cam.fov = baseFov
        cam.updateProjectionMatrix()
        return void settled()
      }
      state.invalidate()
      return
    }

    // ---- Free-look exploration across physical vantage spots ----
    const sp = SPOTS[look] ?? SPOTS[DEFAULT_SPOT]
    if (ms.branch !== 'seat') {
      if (ms.branch === '') {
        yaw.current = targetYaw.current = sp.yaw
        basePitch.current = targetPitch.current = sp.pitch
        camera.position.set(sp.pos[0], sp.pos[1], sp.pos[2])
      } else {
        tmp.normal.set(0, 0, -1).applyQuaternion(camera.quaternion)
        const curY = Math.atan2(-tmp.normal.x, -tmp.normal.z)
        const curP = Math.asin(THREE.MathUtils.clamp(tmp.normal.y, -1, 1)) + pitchOffset.current
        yaw.current = curY
        basePitch.current = curP
        // Keep returning smoothly to the target orientation (shortest arc)
        targetYaw.current = curY + angleDelta(curY, targetYaw.current)
      }
      ms.yawV = ms.pitchV = ms.gx = ms.gxV = ms.gy = ms.gyV = 0
      posV.set(0, 0, 0)
      ms.branch = 'seat'
    }

    const yawT = ms.devYaw ?? targetYaw.current
    const pitchT = targetPitch.current
    const turnSmooth = calm ? 0.06 : ms.dragging ? DRAG_TIME : TURN_TIME
    const gxT = p.overCanvas && !calm && !ms.dragging ? THREE.MathUtils.clamp(p.x, -0.9, 0.9) * 0.065 : 0
    const gyT = p.overCanvas && !calm && !ms.dragging ? THREE.MathUtils.clamp(p.y, -0.9, 0.9) * 0.075 : 0

    ;[yaw.current, ms.yawV] = damp(yaw.current, yawT, ms.yawV, turnSmooth, dt)
    ;[basePitch.current, ms.pitchV] = damp(basePitch.current, pitchT, ms.pitchV, turnSmooth, dt)
    ;[ms.gx, ms.gxV] = damp(ms.gx, gxT, ms.gxV, GLANCE_TIME, dt)
    ;[ms.gy, ms.gyV] = damp(ms.gy, gyT, ms.gyV, GLANCE_TIME, dt)

    const prevFov = fovOffset.current
    ;[fovOffset.current, fovV.current] = damp(fovOffset.current, targetFovOffset.current, fovV.current, calm ? 0.06 : FOV_TIME, dt)
    if (Math.abs(fovOffset.current - prevFov) > 1e-4) {
      cam.fov = baseFov + fovOffset.current
      cam.updateProjectionMatrix()
    }

    tmp.spotPos.set(sp.pos[0], sp.pos[1], sp.pos[2])
    for (const ax of ['x', 'y', 'z'] as const) {
      ;[camera.position[ax], posV[ax]] = damp(camera.position[ax], tmp.spotPos[ax], posV[ax], calm ? 0.08 : MOVE_TIME, dt)
    }

    const y = yaw.current - ms.gx
    const pitch = THREE.MathUtils.clamp(basePitch.current - ms.gy - pitchOffset.current, -1.0, 0.85)
    tmp.look.set(-Math.sin(y) * Math.cos(pitch), Math.sin(pitch), -Math.cos(y) * Math.cos(pitch)).add(camera.position)
    camera.lookAt(tmp.look)
    syncTelemetry(y)

    const still =
      !ms.dragging &&
      Math.abs(yaw.current - yawT) +
        Math.abs(basePitch.current - pitchT) +
        Math.abs(ms.gx - gxT) +
        Math.abs(ms.gy - gyT) +
        Math.abs(fovOffset.current - targetFovOffset.current) <
        2e-4 &&
      Math.abs(ms.yawV) + Math.abs(ms.pitchV) + Math.abs(ms.gxV) + Math.abs(ms.gyV) + Math.abs(fovV.current) < 2e-3 &&
      camera.position.distanceToSquared(tmp.spotPos) < 1e-8

    if (still) {
      yaw.current = yawT
      basePitch.current = pitchT
      ms.gx = gxT
      ms.gy = gyT
      fovOffset.current = targetFovOffset.current
      ms.yawV = ms.pitchV = ms.gxV = ms.gyV = fovV.current = 0
      camera.position.copy(tmp.spotPos)
      posV.set(0, 0, 0)
      settled()
    } else {
      state.invalidate()
    }
  })

  return null
}
