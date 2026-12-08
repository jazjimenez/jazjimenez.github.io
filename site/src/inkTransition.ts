/**
 * The landing → simple version hand-off as printer's ink: a halftone edge of blue dots rises from
 * the bottom of the screen until the whole screen is solid ink (p = 0 → 0.55), then keeps travelling
 * up and leaves off the top, its trailing edge of shrinking dots revealing the simple version
 * underneath (p = 0.55 → 1). Scrolling back runs it in reverse: the ink comes down from the top and
 * drains out at the bottom. One canvas, one path of circles per frame; nothing is drawn at rest (p = 0 or 1).
 */
const INK = '#3034b8'
const CELL = 22 // dot pitch in CSS px
const EDGE = 160 // px of halftone fringe above the rising ink
const MAX_R = CELL * 0.74 // past ~0.71 of the pitch neighbouring dots touch: solid ink

/** A stable 0..1 value per grid cell, so the wavefront is ragged like real ink, not ruled. */
function hash(i: number, j: number) {
  const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453
  return s - Math.floor(s)
}
const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))

export function drawInk(canvas: HTMLCanvasElement, p: number) {
  const w = canvas.clientWidth
  const h = canvas.clientHeight
  const ctx = canvas.getContext('2d')
  if (!ctx || !w || !h) return
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)
  if (p <= 0.002 || p >= 0.998) {
    canvas.style.visibility = 'hidden'
    return
  }
  canvas.style.visibility = 'visible'

  const FULL = 0.55 // the ink reaches the top of the screen here
  const grow = Math.min(1, p / FULL)
  const sheetTop = (1 - p) * h // where the simple version's top edge is on screen
  // the ink's top edge: from just below the screen to just above it, so it is solid at p = FULL. Early
  // on the page rises faster than that, so the edge also stays a full fringe ahead of the page's top:
  // the page (its white and its own dotted strip) never shows before the ink clears
  const inkTop = Math.min(h + EDGE - grow * (h + 2 * EDGE), sheetTop - EDGE * 1.6 * Math.min(1, p / 0.05))
  const clear = Math.max(0, (p - FULL) / (1 - FULL))
  // the ink's trailing (bottom) edge, sweeping from just below the screen to just above it
  const inkBottom = h + EDGE - clear * (h + 2 * EDGE)

  // A wavy edge (two slow sine waves across the screen) instead of per-dot noise, plus a whisper of
  // grain, so the fringe reads as one clean halftone gradient with no stray flecks or pinholes.
  const WAVE = EDGE * 0.4
  const wave = (x: number, phase: number) => WAVE * (0.6 * Math.sin(x * 0.0055 + phase) + 0.4 * Math.sin(x * 0.0137 + phase * 2.3))
  const GRAIN = 0.03
  const MIN_R = CELL * 0.14 // smaller dots read as specks: skip them

  ctx.beginPath()
  const rowH = CELL * 0.866
  for (let j = 0, y = 0; y <= h + CELL; j++, y = j * rowH) {
    // the page's strip starts with solid blue: overlap it so no hairline shows at the page's top edge
    const clearing = clear > 0 && y > sheetTop + 30
    // a row that is solid for any wave and grain is one filled strip, not overlapping circles
    const solidIn = (y - inkTop - WAVE) / EDGE - GRAIN >= 1
    const solidOut = !clearing || (inkBottom - WAVE - y) / EDGE - GRAIN >= 1
    if (solidIn && solidOut) {
      ctx.rect(0, y - rowH * 0.6, w, rowH * 1.2)
      continue
    }
    const off = j % 2 ? CELL / 2 : 0
    for (let i = 0, x = -off; x <= w + CELL; i++, x = i * CELL - off) {
      const grain = (hash(i, j) - 0.5) * 2 * GRAIN
      // rising ink: solid below its edge, a fringe of growing dots above it (it climbs faster than
      // the page, so the page always arrives hidden under it)
      const tIn = smooth((y - inkTop - wave(x, 0.7)) / EDGE + grain)
      // trailing edge: solid above it, a fringe of shrinking dots below it. Above the rising page's top
      // edge the ink stays solid, so it runs into the page's own blue strip with no gap
      const tOut = clearing ? smooth((inkBottom - wave(x, 2.1) - y) / EDGE + grain) : 1
      const tone = Math.min(tIn, tOut)
      const r = MAX_R * Math.sqrt(tone) // area carries the tone, as in print
      if (r < MIN_R) continue
      ctx.moveTo(x + r, y)
      ctx.arc(x, y, r, 0, Math.PI * 2)
    }
  }
  ctx.fillStyle = INK
  ctx.fill()
}
