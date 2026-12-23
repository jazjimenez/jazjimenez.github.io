import { useEffect, useRef } from 'react'
import { reducedMotion } from './reducedMotion'

/**
 * Unified, page-anchored circular halftone field for the landing page and simple (CV) page.
 *
 * Rather than floating an isolated circle over the page, dots live on a single hexagonal halftone
 * lattice anchored to the document itself:
 *  - On the landing page (`variant="welcome"`), the top-right and bottom-right corner halftones
 *    are rendered on the exact same lattice (`CELL = 16px`), so as the cursor approaches a corner
 *    its circular halftone wave physically ripples through and bridges seamlessly into the
 *    background dots.
 *  - On the simple page (`variant="sticky"`), the lattice locks pixel-for-pixel to
 *    `halftone-strip.svg` (`CELL = 22px`, `rowH = 22 * √3/2`) and tracks the page's scroll offset,
 *    so the halftone wave glides along the paper as you move or scroll and flows directly out of
 *    the top halftone banner.
 *
 * Cursor motion drives a critically-damped 2nd-order spring lead plus a chained fluid wake ribbon,
 * giving dots gentle Antigravity radial displacement and smooth area-proportional halftone sizing
 * while keeping an open, legible center right beneath the pointer.
 */

const TAU = Math.PI * 2
const HEX_Y = 0.8660254037844386
const PULSE_MS = 560
const TRAIL_LEN = 8
const BUCKETS = 6
const BUCKET_ALPHAS = [0.09, 0.17, 0.27, 0.39, 0.62, 0.86] as const

interface TrailNode {
  x: number
  y: number
}

interface CanvasEntry {
  canvas: HTMLCanvasElement
  variant: 'welcome' | 'sticky'
  dirty: boolean
}

const canvases = new Set<CanvasEntry>()

// Pre-allocated flat coordinate buffers per opacity bucket: [x0, y0, r0, ...]
const bucketData: number[][] = Array.from({ length: BUCKETS }, () => [])

// 2nd-order critically-damped spring for silky lead cursor motion (C1-continuous velocity)
let leadX = 0
let leadY = 0
let leadVx = 0
let leadVy = 0

// Fluid wake ribbon trailing the lead position along the cursor's path
const trail: TrailNode[] = Array.from({ length: TRAIL_LEN }, () => ({ x: 0, y: 0 }))

let listening = false
let rafId = 0
let lastTime = 0
let targetX = 0
let targetY = 0
let hasPointer = false
let visibility = 0
let targetVis = 0
let smoothSpeed = 0
let scrollKick = 0
let pulseStart = -1e9
let motionQuery: MediaQueryList | null = null

const clamp01 = (v: number) => (v <= 0 ? 0 : v >= 1 ? 1 : v)
const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0))
  return t * t * (3 - 2 * t)
}

function clearEntry(entry: CanvasEntry) {
  if (!entry.dirty) return
  const ctx = entry.canvas.getContext('2d')
  if (ctx) {
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, entry.canvas.width, entry.canvas.height)
  }
  entry.dirty = false
}

function clearAll() {
  for (const entry of canvases) clearEntry(entry)
}

function stopLoop() {
  if (rafId) {
    cancelAnimationFrame(rafId)
    rafId = 0
  }
  lastTime = 0
}

function wakeLoop() {
  if (rafId || canvases.size === 0 || document.hidden || reducedMotion()) return
  lastTime = performance.now()
  rafId = requestAnimationFrame(tick)
}

/** Paint static resting state immediately (keeps welcome corner halftones crisp before pointer enters). */
function renderResting() {
  if (document.hidden || reducedMotion()) return
  const now = performance.now()
  const scale = Math.max(0.85, Math.min(1.15, Math.min(window.innerWidth, window.innerHeight) / 900))
  for (const entry of canvases) {
    if (entry.variant === 'welcome') {
      drawWelcome(entry, now * 0.001, scale, 0, -1)
    } else {
      clearEntry(entry)
    }
  }
}

function snapTo(x: number, y: number) {
  leadX = x
  leadY = y
  leadVx = 0
  leadVy = 0
  for (let i = 0; i < TRAIL_LEN; i++) {
    trail[i].x = x
    trail[i].y = y
  }
  smoothSpeed = 0
}

function onPointerMove(e: PointerEvent) {
  if (e.pointerType === 'touch') {
    targetVis = 0
    return
  }
  if (reducedMotion()) return
  const snap = !hasPointer || visibility < 0.015
  targetX = e.clientX
  targetY = e.clientY
  if (snap) {
    snapTo(targetX, targetY)
    hasPointer = true
  }
  targetVis = 1
  wakeLoop()
}

function onPointerDown(e: PointerEvent) {
  if (e.pointerType === 'touch' || reducedMotion()) return
  if (hasPointer) {
    pulseStart = performance.now()
    wakeLoop()
  }
}

function onPointerLeave() {
  targetVis = 0
  wakeLoop()
}

function onScroll() {
  if (!hasPointer || reducedMotion()) return
  scrollKick = Math.min(1, scrollKick + 0.35)
  wakeLoop()
}

function onResize() {
  if (rafId) return
  renderResting()
}

function onVisibilityChange() {
  if (document.hidden) {
    stopLoop()
  } else if (targetVis > 0 || visibility > 0.004) {
    wakeLoop()
  } else {
    renderResting()
  }
}

function onMotionChange() {
  if (reducedMotion()) {
    targetVis = 0
    visibility = 0
    stopLoop()
    clearAll()
  } else {
    renderResting()
  }
}

function attachListeners() {
  if (listening || typeof window === 'undefined') return
  listening = true
  window.addEventListener('pointermove', onPointerMove, { passive: true })
  window.addEventListener('pointerdown', onPointerDown, { passive: true })
  window.addEventListener('scroll', onScroll, { passive: true, capture: true })
  window.addEventListener('resize', onResize, { passive: true })
  document.documentElement.addEventListener('pointerleave', onPointerLeave, { passive: true })
  window.addEventListener('blur', onPointerLeave)
  document.addEventListener('visibilitychange', onVisibilityChange)
  if (typeof matchMedia === 'function') {
    motionQuery = matchMedia('(prefers-reduced-motion: reduce)')
    motionQuery.addEventListener('change', onMotionChange)
  }
}

function detachListeners() {
  if (!listening) return
  listening = false
  stopLoop()
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerdown', onPointerDown)
  window.removeEventListener('scroll', onScroll, true)
  window.removeEventListener('resize', onResize)
  document.documentElement.removeEventListener('pointerleave', onPointerLeave)
  window.removeEventListener('blur', onPointerLeave)
  document.removeEventListener('visibilitychange', onVisibilityChange)
  motionQuery?.removeEventListener('change', onMotionChange)
  motionQuery = null
}

function prepareCanvas(canvas: HTMLCanvasElement, w: number, h: number): CanvasRenderingContext2D | null {
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  const pw = Math.round(w * dpr)
  const ph = Math.round(h * dpr)
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw
    canvas.height = ph
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)
  return ctx
}

function resetBuckets() {
  for (let b = 0; b < BUCKETS; b++) bucketData[b].length = 0
}

function pushDot(x: number, y: number, r: number, alpha: number) {
  if (r < 0.35 || alpha < 0.04) return
  // Map alpha to the nearest pre-batched opacity tier
  let bi = 0
  let best = Math.abs(alpha - BUCKET_ALPHAS[0])
  for (let k = 1; k < BUCKETS; k++) {
    const diff = Math.abs(alpha - BUCKET_ALPHAS[k])
    if (diff < best) {
      best = diff
      bi = k
    }
  }
  const arr = bucketData[bi]
  arr.push(x, y, r)
}

function flushBuckets(ctx: CanvasRenderingContext2D) {
  for (let b = 0; b < BUCKETS; b++) {
    const arr = bucketData[b]
    if (arr.length === 0) continue
    ctx.beginPath()
    for (let i = 0; i < arr.length; i += 3) {
      const x = arr[i]
      const y = arr[i + 1]
      const r = arr[i + 2]
      ctx.moveTo(x + r, y)
      ctx.arc(x, y, r, 0, TAU)
    }
    ctx.fillStyle = `rgba(48, 52, 184, ${BUCKET_ALPHAS[b]})`
    ctx.fill()
  }
}

/**
 * Evaluate the fluid circular halftone field & Antigravity displacement at viewport point (vx, vy).
 * Combines a circular breathing halo around the lead node with a trailing fluid ribbon along the
 * cursor's path so the wave genuinely flows across the page's halftone lattice.
 */
function sampleCursorField(
  vx: number,
  vy: number,
  t: number,
  scale: number,
  speedNorm: number,
  pulseProgress: number,
  out: { tone: number; prox: number; dx: number; dy: number },
) {
  out.tone = 0
  out.prox = 0
  out.dx = 0
  out.dy = 0
  if (visibility < 0.006) return

  const lx = vx - trail[0].x
  const ly = vy - trail[0].y
  const leadDist = Math.hypot(lx, ly)
  const angle = Math.atan2(ly, lx)

  // Soft organic angular modulation so the circular ring breathes like Antigravity's halo
  const wave =
    0.58 * Math.sin(angle * 3 + t * 0.85) +
    0.42 * Math.cos(angle * 2 - t * 0.58)
  const breath = Math.sin(t * 1.1) * 4.5

  // Primary circular ring profile around lead cursor: open eye at center, silky Gaussian crest
  const ringCenter = (70 + breath + wave * 8 + speedNorm * 12) * scale
  const ringSigma = (40 + speedNorm * 10) * scale
  const dRing = leadDist - ringCenter
  let ringTone = Math.exp(-(dRing * dRing) / (2 * ringSigma * ringSigma))
  // Keep a calm, legible open eye right under the pointer
  const eyeMask = smoothstep(18 * scale, 48 * scale, leadDist)
  ringTone *= eyeMask

  // Subtle outward traveling ripple on click
  let rippleBoost = 0
  let ripplePush = 0
  if (pulseProgress >= 0 && pulseProgress < 1) {
    const pRadius = (28 + pulseProgress * 165) * scale
    const dp = leadDist - pRadius
    const env = Math.exp(-(dp * dp) / (2 * (26 * scale) * (26 * scale))) * (1 - pulseProgress)
    rippleBoost = env * 0.55
    ripplePush = env * 6.5 * scale
  }

  // Fluid trailing wake along the path the cursor moved across the page
  let wakeTone = 0
  let pushX = 0
  let pushY = 0

  if (leadDist > 0.5 && leadDist < 210 * scale) {
    const pushEnv = Math.exp(-Math.pow((leadDist - ringCenter * 0.85) / (58 * scale), 2))
    const radialPush = ((4.5 + speedNorm * 4.5 + wave * 2.0) * scale * pushEnv + ripplePush) * visibility
    pushX += (lx / leadDist) * radialPush
    pushY += (ly / leadDist) * radialPush
  }

  for (let k = 1; k < TRAIL_LEN; k++) {
    const node = trail[k]
    const tx = vx - node.x
    const ty = vy - node.y
    const frac = k / (TRAIL_LEN - 1) // 0..1 along tail
    const rad = (98 - frac * 38) * scale
    const d2 = tx * tx + ty * ty
    const maxR = rad * 1.9
    if (d2 >= maxR * maxR) continue
    const d = Math.sqrt(d2)
    // Soft circular wake crest that trails behind moving cursor and merges into the ring when still
    const wCenter = (46 - frac * 20) * scale
    const wSigma = (38 - frac * 10) * scale
    const dw = d - wCenter
    const weight = (1 - frac * 0.72) * (0.28 + 0.72 * speedNorm)
    const sample = Math.exp(-(dw * dw) / (2 * wSigma * wSigma)) * weight * smoothstep(10 * scale, 32 * scale, d)
    if (sample > wakeTone) wakeTone = sample

    if (d > 0.5 && speedNorm > 0.03) {
      const p = (1 - d / maxR) * (1 - frac) * 3.8 * scale * speedNorm * visibility
      pushX += (tx / d) * p
      pushY += (ty / d) * p
    }
  }

  // Subtle velocity-aligned flow so dots lean gently along the direction of motion
  const flowGain = Math.min(1, ringTone + wakeTone) * visibility * 0.0075 * scale
  pushX += leadVx * flowGain
  pushY += leadVy * flowGain

  const rawTone = Math.min(1, Math.max(ringTone, wakeTone * 0.92) + rippleBoost)
  out.tone = rawTone * visibility
  // Smooth broad proximity envelope for bridging cleanly into background halftones
  out.prox = Math.exp(-(leadDist * leadDist) / (2 * (135 * scale) * (135 * scale))) * visibility
  out.dx = pushX
  out.dy = pushY
}

function getTrailBounds(scale: number) {
  const pad = 205 * scale
  let minX = trail[0].x
  let maxX = trail[0].x
  let minY = trail[0].y
  let maxY = trail[0].y
  for (let i = 1; i < TRAIL_LEN; i++) {
    if (trail[i].x < minX) minX = trail[i].x
    if (trail[i].x > maxX) maxX = trail[i].x
    if (trail[i].y < minY) minY = trail[i].y
    if (trail[i].y > maxY) maxY = trail[i].y
  }
  return { minX: minX - pad, maxX: maxX + pad, minY: minY - pad, maxY: maxY + pad }
}

/** Landing page: unified 16px hexagonal halftone lattice combining the corner halftones and cursor wave. */
function drawWelcome(entry: CanvasEntry, t: number, scale: number, speedNorm: number, pulseProgress: number) {
  const { canvas } = entry
  const simple = document.getElementById('simple')
  if (simple && simple.getBoundingClientRect().top <= 1) {
    clearEntry(entry)
    return
  }
  const rect = canvas.getBoundingClientRect()
  const vw = window.innerWidth
  const vh = window.innerHeight
  if (rect.width < 1 || rect.height < 1 || rect.bottom <= 0 || rect.top >= vh) {
    clearEntry(entry)
    return
  }

  const ctx = prepareCanvas(canvas, rect.width, rect.height)
  if (!ctx) return
  entry.dirty = true
  resetBuckets()

  const CELL = 16
  const rowH = CELL * HEX_Y
  const barH = Math.max(46, Math.min(84, rect.height * 0.085))
  const vmin = Math.min(rect.width, rect.height)
  const narrow = vw <= 720 || vw / vh < 0.95

  // Top-right corner halftone (matching .halftone--b below the clock bar)
  const topCornerR = Math.min(vmin * 0.46, 420) * 0.68
  const topCx = rect.width
  const topCy = barH

  // Bottom-right corner halftone (matching .halftone--a)
  const botCornerR = narrow ? 0 : Math.min(vmin * 0.38, 340) * 0.72
  const botCx = rect.width
  const botCy = rect.height

  const hasCursor = visibility >= 0.006
  const tb = hasCursor ? getTrailBounds(scale) : null
  const cMinX = tb ? tb.minX - rect.left : 1e9
  const cMaxX = tb ? tb.maxX - rect.left : -1e9
  const cMinY = tb ? tb.minY - rect.top : 1e9
  const cMaxY = tb ? tb.maxY - rect.top : -1e9

  const sample = { tone: 0, prox: 0, dx: 0, dy: 0 }
  const maxRow = Math.ceil((rect.height + CELL) / rowH)
  const maxCol = Math.ceil((rect.width + CELL) / CELL) + 1

  for (let j = -1; j <= maxRow; j++) {
    const gy = j * rowH
    const inTopY = gy >= barH - CELL && gy <= topCy + topCornerR + CELL
    const inBotY = botCornerR > 0 && gy >= botCy - botCornerR - CELL
    const inCurY = hasCursor && gy >= cMinY && gy <= cMaxY
    if (!inTopY && !inBotY && !inCurY) continue

    const off = (j & 1) !== 0 ? CELL * 0.5 : 0
    for (let i = -1; i <= maxCol; i++) {
      const gx = i * CELL + off

      // Corner halftone tone (same smooth radial falloff as .halftone--a / .halftone--b)
      let cornerTone = 0
      if (inTopY && gx >= topCx - topCornerR - CELL) {
        const d = Math.hypot(gx - topCx, gy - topCy)
        if (d < topCornerR) {
          const belowBar = smoothstep(barH - 4, barH + 14, gy)
          const falloff = 1 - d / topCornerR
          cornerTone = Math.max(cornerTone, falloff * falloff * belowBar * 0.85)
        }
      }
      if (inBotY && gx >= botCx - botCornerR - CELL) {
        const d = Math.hypot(gx - botCx, gy - botCy)
        if (d < botCornerR) {
          const falloff = 1 - d / botCornerR
          cornerTone = Math.max(cornerTone, falloff * falloff * 0.96)
        }
      }

      const nearCursor = inCurY && gx >= cMinX && gx <= cMaxX
      if (cornerTone < 0.008 && !nearCursor) continue

      let cursorTone = 0
      let cursorProx = 0
      let dx = 0
      let dy = 0
      if (nearCursor) {
        sampleCursorField(gx + rect.left, gy + rect.top, t, scale, speedNorm, pulseProgress, sample)
        cursorTone = sample.tone
        cursorProx = sample.prox
        dx = sample.dx
        dy = sample.dy
      }

      // Smooth metaball-like bridge where the cursor wave meets the background corner halftone
      const bridge = cornerTone > 0 && cursorProx > 0 ? Math.min(1, Math.sqrt(cornerTone) * cursorProx * 1.15) : 0
      const combined = Math.min(1, 1 - (1 - cornerTone) * (1 - cursorTone) + bridge * 0.22)
      if (combined < 0.015) continue

      // Gentle ambient shimmer along the active halftone wave (still at rest when cursor is away)
      const shimmer =
        nearCursor && (cursorTone > 0.02 || bridge > 0.02)
          ? Math.sin(gx * 0.024 + gy * 0.018 - t * 1.4) * 0.1 * Math.min(1, cursorTone + bridge)
          : 0

      // True print halftone sizing: corner dots stay crisp (~2.6–3.4px), cursor wave scales smoothly
      const cornerR = cornerTone > 0 ? (1.45 + 2.05 * Math.sqrt(cornerTone)) : 0
      const cursorR = cursorTone > 0 ? 3.55 * Math.sqrt(cursorTone) * scale : 0
      const r = Math.max(cornerR, cursorR) * (1 + shimmer + bridge * 0.16)

      // Corner dots reach full print blue; cursor-only dots stay airy & legible behind copy
      const cornerAlpha = cornerTone > 0 ? 0.14 + 0.74 * Math.pow(cornerTone, 0.72) : 0
      const cursorAlpha = cursorTone > 0 ? 0.08 + 0.34 * Math.pow(cursorTone, 0.85) : 0
      const alpha = Math.min(0.88, Math.max(cornerAlpha, cursorAlpha) + bridge * 0.14)

      pushDot(gx + dx, gy + dy, r, alpha)
    }
  }

  flushBuckets(ctx)
}

/**
 * Simple (CV) page: 22px hexagonal halftone lattice locked sub-pixel to `halftone-strip.svg` and
 * anchored to the document scroll position so the wave moves smoothly along the page and flows
 * seamlessly out of the top halftone banner.
 */
function drawSimple(entry: CanvasEntry, t: number, scale: number, speedNorm: number, pulseProgress: number) {
  const { canvas } = entry
  if (visibility < 0.006) {
    clearEntry(entry)
    return
  }

  const rect = canvas.getBoundingClientRect()
  const vh = window.innerHeight
  if (rect.width < 1 || rect.height < 1 || rect.bottom <= 0 || rect.top >= vh) {
    clearEntry(entry)
    return
  }

  const section = canvas.closest('.simple-section') ?? canvas.parentElement
  const secRect = section ? section.getBoundingClientRect() : rect

  const ctx = prepareCanvas(canvas, rect.width, rect.height)
  if (!ctx) return
  entry.dirty = true
  resetBuckets()

  // Exact lattice parameters of halftone-strip.svg & inkTransition.ts
  const CELL = 22
  const rowH = CELL * HEX_Y

  const tb = getTrailBounds(scale)
  // Convert viewport trail bounds into section-anchored document coordinates
  const minDocX = tb.minX - secRect.left
  const maxDocX = tb.maxX - secRect.left
  const minDocY = Math.max(124, tb.minY - secRect.top)
  const maxDocY = Math.min(secRect.height + CELL, tb.maxY - secRect.top)
  if (minDocY > maxDocY) return

  const jStart = Math.max(6, Math.floor(minDocY / rowH) - 1)
  const jEnd = Math.ceil(maxDocY / rowH) + 1
  const iStart = Math.floor(minDocX / CELL) - 1
  const iEnd = Math.ceil(maxDocX / CELL) + 1

  const sample = { tone: 0, prox: 0, dx: 0, dy: 0 }

  for (let j = jStart; j <= jEnd; j++) {
    const docY = j * rowH
    const vpY = secRect.top + docY
    const localY = vpY - rect.top
    if (localY < -CELL || localY > rect.height + CELL) continue

    // Soft blend right out of halftone-strip.svg's bottom fringe (y = 133..240px in section coords)
    const belowSolidBand = smoothstep(126, 152, docY)
    const stripFringe = docY < 260 ? (1 - smoothstep(148, 256, docY)) * belowSolidBand : 0

    const off = (j & 1) !== 0 ? CELL * 0.5 : 0
    for (let i = iStart; i <= iEnd; i++) {
      const docX = i * CELL + off
      const vpX = secRect.left + docX
      const localX = vpX - rect.left
      if (localX < -CELL || localX > rect.width + CELL) continue

      sampleCursorField(vpX, vpY, t, scale, speedNorm, pulseProgress, sample)

      // When the cursor nears the top halftone strip, dots smoothly bridge out of its exact lattice
      const bridge = stripFringe > 0 ? stripFringe * sample.prox * 0.95 : 0
      const tone = Math.min(1, Math.max(sample.tone, bridge * 0.85) * belowSolidBand)
      if (tone < 0.015) continue

      // Gentle displacement attenuates right where dots meet the static SVG banner so they lock cleanly
      const dispMask = smoothstep(140, 195, docY)
      const shimmer = Math.sin(docX * 0.02 + docY * 0.016 - t * 1.35) * 0.09 * tone

      // At the strip fringe (j = 8, docY = 152.4, SVG r = 5.04px), match dot weight as it bridges
      const r = (4.45 * Math.sqrt(tone) * scale + bridge * 1.45) * (1 + shimmer)
      const alpha = Math.min(0.84, 0.08 + 0.34 * Math.pow(tone, 0.85) + bridge * 0.42)

      pushDot(localX + sample.dx * dispMask, localY + sample.dy * dispMask, r, alpha)
    }
  }

  flushBuckets(ctx)
}

function tick(now: number) {
  rafId = 0
  if (canvases.size === 0 || document.hidden || reducedMotion()) {
    clearAll()
    return
  }

  const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000))
  lastTime = now

  const visRate = targetVis > visibility ? 6.8 : 4.2
  visibility += (targetVis - visibility) * (1 - Math.exp(-visRate * dt))

  // Critically-damped spring for silky-smooth cursor tracking (natural inertia, zero overshoot jitter)
  const omega = 13.5
  const ax = omega * omega * (targetX - leadX) - 2 * omega * leadVx
  const ay = omega * omega * (targetY - leadY) - 2 * omega * leadVy
  leadVx += ax * dt
  leadVy += ay * dt
  leadX += leadVx * dt
  leadY += leadVy * dt

  // Chain the fluid wake ribbon smoothly behind the lead position
  trail[0].x = leadX
  trail[0].y = leadY
  for (let i = 1; i < TRAIL_LEN; i++) {
    const rate = 16.5 - i * 1.15
    const k = 1 - Math.exp(-rate * dt)
    trail[i].x += (trail[i - 1].x - trail[i].x) * k
    trail[i].y += (trail[i - 1].y - trail[i].y) * k
  }

  scrollKick *= Math.exp(-4.5 * dt)
  const instSpeed = Math.hypot(leadVx, leadVy)
  smoothSpeed += (Math.min(1800, instSpeed) - smoothSpeed) * (1 - Math.exp(-7 * dt))
  const speedNorm = Math.min(1, smoothSpeed / 1050 + scrollKick * 0.45)

  const scale = Math.max(0.85, Math.min(1.15, Math.min(window.innerWidth, window.innerHeight) / 900))
  const t = now * 0.001
  const pulseProgress = (now - pulseStart) / PULSE_MS

  if (targetVis === 0 && visibility < 0.004) {
    visibility = 0
    renderResting()
    return
  }

  for (const entry of canvases) {
    if (entry.variant === 'welcome') {
      drawWelcome(entry, t, scale, speedNorm, pulseProgress)
    } else {
      drawSimple(entry, t, scale, speedNorm, pulseProgress)
    }
  }

  rafId = requestAnimationFrame(tick)
}

export default function CursorHalftone({
  active = true,
  variant = 'welcome',
  className,
}: {
  active?: boolean
  variant?: 'welcome' | 'sticky'
  className?: string
}) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (!active) return
    const canvas = ref.current
    if (!canvas) return
    if (typeof matchMedia === 'function' && matchMedia('(hover: none)').matches) return

    const entry: CanvasEntry = { canvas, variant, dirty: false }
    canvases.add(entry)
    attachListeners()

    if (hasPointer && targetVis > 0 && !reducedMotion()) {
      wakeLoop()
    } else if (variant === 'welcome') {
      renderResting()
    }

    return () => {
      clearEntry(entry)
      canvases.delete(entry)
      if (canvases.size === 0) detachListeners()
    }
  }, [active, variant])

  if (variant === 'sticky') {
    return (
      <div className="cursor-halftone-sticky" aria-hidden>
        <canvas ref={ref} className="cursor-halftone cursor-halftone--sticky" />
      </div>
    )
  }

  return <canvas ref={ref} className={`cursor-halftone cursor-halftone--welcome${className ? ` ${className}` : ''}`} aria-hidden />
}
