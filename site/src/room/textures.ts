import * as THREE from 'three'
import { projects } from '../data/content'
import { isPublicProject, pub } from '../data/publish'

// Small canvas-drawn textures, so the room needs no image files.

export function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

/** Woven banig mat: natural straw with faded dyed bands. */
export function banigTexture() {
  return canvasTexture(512, 512, (g) => {
    const r = rand(3)
    const s = 12
    const bands = ['#d9c08c', '#a3523f', '#d9c08c', '#4f7464', '#d9c08c', '#c99a3f']
    for (let y = 0; y < 512; y += s)
      for (let x = 0; x < 512; x += s) {
        const band = bands[Math.floor(y / 72) % bands.length]
        const over = (x / s + y / s) % 2 === 0
        g.fillStyle = over ? band : '#e2cfa3'
        g.fillRect(x, y, s, s)
        // straw fibres
        g.fillStyle = `rgba(90,60,25,${0.08 + r() * 0.1})`
        if (over) g.fillRect(x, y + s / 2 - 0.5, s, 1)
        else g.fillRect(x + s / 2 - 0.5, y, 1, s)
        g.strokeStyle = 'rgba(80,50,20,.18)'
        g.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1)
      }
    g.strokeStyle = '#8a6a3e'
    g.lineWidth = 14
    g.strokeRect(7, 7, 498, 498)
  })
}

/** Tiny desktop shown on the laptop screen in the room. */
export function laptopScreenTexture() {
  return canvasTexture(512, 320, (g) => {
    const grad = g.createLinearGradient(0, 0, 512, 320)
    grad.addColorStop(0, '#3a2e5a')
    grad.addColorStop(0.6, '#8a4a5a')
    grad.addColorStop(1, '#e8a33a')
    g.fillStyle = grad
    g.fillRect(0, 0, 512, 320)
    g.fillStyle = 'rgba(0,0,0,.35)'
    g.fillRect(0, 0, 512, 18)
    g.fillStyle = '#fff'
    g.font = '600 12px Inter, sans-serif'
    g.fillText('Jaztin', 12, 13)
    // icons
    const icons = ['#4a8ad8', '#ffffff', '#ffffff', '#4a8ad8', '#2e6b5e']
    icons.forEach((c, i) => {
      g.fillStyle = c
      g.beginPath()
      g.roundRect(460, 32 + i * 48, 34, 30, 6)
      g.fill()
    })
    // dock
    g.fillStyle = 'rgba(255,255,255,.3)'
    g.beginPath()
    g.roundRect(150, 276, 212, 36, 10)
    g.fill()
    ;['#4a8ad8', '#222', '#2e6b5e', '#c0392b', '#e8a33a'].forEach((c, i) => {
      g.fillStyle = c
      g.beginPath()
      g.roundRect(160 + i * 40, 282, 28, 24, 6)
      g.fill()
    })
    g.fillStyle = 'rgba(255,255,255,.92)'
    g.font = '600 22px Inter, sans-serif'
    g.fillText("Jaztin's laptop", 60, 160)
  })
}

let grainTile: HTMLCanvasElement | null = null
function getGrainTile() {
  if (grainTile) return grainTile
  const t = document.createElement('canvas')
  t.width = 128
  t.height = 128
  const g = t.getContext('2d')!
  const r = rand(110)
  for (let i = 0; i < 380; i++) {
    const v = r() > 0.5 ? 255 : 0
    g.fillStyle = `rgba(${v},${v},${v},${0.03 + r() * 0.04})`
    g.fillRect(r() * 128, r() * 128, 1.5, 1.5)
  }
  grainTile = t
  return t
}

/** A typographic film poster (my own design — title, year, colour mood; no official artwork). */
export function posterTexture(title: string, year: number, top: string, bottom: string, accent: string, seed = 1) {
  return canvasTexture(256, 384, (g) => {
    g.scale(0.5, 0.5)
    const r = rand(seed * 97 + 13)
    const grad = g.createLinearGradient(0, 0, 0, 768)
    grad.addColorStop(0, top)
    grad.addColorStop(1, bottom)
    g.fillStyle = grad
    g.fillRect(0, 0, 512, 768)
    // a soft abstract "moon" and horizon line — each poster a little different
    g.globalAlpha = 0.22
    g.fillStyle = accent
    g.beginPath()
    g.arc(140 + r() * 230, 200 + r() * 120, 70 + r() * 60, 0, Math.PI * 2)
    g.fill()
    g.globalAlpha = 0.35
    g.fillRect(48, 470, 416, 2)
    g.globalAlpha = 1
    // film grain via reusable tiled pattern (avoids 9,000 fillRects per poster)
    const pat = g.createPattern(getGrainTile(), 'repeat')
    if (pat) {
      g.fillStyle = pat
      g.fillRect(0, 0, 512, 768)
    }
    g.fillStyle = accent
    g.textAlign = 'left'
    g.font = '600 18px Inter, sans-serif'
    g.globalAlpha = 0.8
    g.fillText("JAZU_'S FAVOURITE", 48, 70)
    g.globalAlpha = 1
    // title, wrapped to the poster width
    g.font = '800 64px Inter, sans-serif'
    const words = title.toUpperCase().split(' ')
    const lines: string[] = []
    let line = ''
    for (const w of words) {
      const test = line ? `${line} ${w}` : w
      if (g.measureText(test).width > 416 && line) {
        lines.push(line)
        line = w
      } else line = test
    }
    lines.push(line)
    const startY = 690 - (lines.length - 1) * 66 - 60
    lines.forEach((l, i) => g.fillText(l, 48, startY + i * 66))
    g.font = '500 26px Inter, sans-serif'
    g.globalAlpha = 0.85
    g.fillText(String(year), 48, 712)
    g.globalAlpha = 1
  })
}

/** A printed first page of a paper: title, authors, two columns of text (IEEE-ish layout). */
export function paperPageTexture(title: string, authors: string, seed = 3) {
  return canvasTexture(512, 724, (g) => {
    const r = rand(seed * 31 + 7)
    g.fillStyle = '#fbfaf6'
    g.fillRect(0, 0, 512, 724)
    g.fillStyle = '#1d1d1f'
    g.textAlign = 'center'
    g.font = '700 22px Georgia, serif'
    // wrap the title
    const words = title.split(' ')
    const lines: string[] = []
    let line = ''
    for (const w of words) {
      const test = line ? `${line} ${w}` : w
      if (g.measureText(test).width > 420 && line) {
        lines.push(line)
        line = w
      } else line = test
    }
    lines.push(line)
    lines.forEach((l, i) => g.fillText(l, 256, 58 + i * 27))
    let y = 58 + lines.length * 27 + 6
    g.font = 'italic 13px Georgia, serif'
    g.fillStyle = '#3a3a3c'
    g.fillText(authors, 256, y)
    y += 30
    // abstract block, then two columns of "text"
    g.fillStyle = '#9a9a9e'
    for (let i = 0; i < 6; i++) g.fillRect(48, y + i * 11, 416 - (i === 5 ? 160 : r() * 20), 4)
    y += 6 * 11 + 18
    for (const x0 of [40, 266]) {
      let yy = y
      for (let i = 0; yy < 690; i++) {
        if (r() < 0.06) {
          g.fillStyle = '#c8c8cc' // a figure or table
          g.fillRect(x0, yy, 206, 70)
          yy += 84
          continue
        }
        g.fillStyle = r() < 0.08 ? '#55555a' : '#a4a4a8'
        g.fillRect(x0, yy, 206 - (r() < 0.15 ? r() * 90 : r() * 10), 4)
        yy += 10
      }
    }
  })
}

/** Framed certificate on the wall: sharp enough to read when you zoom in on it. */
export function certificateTexture(kicker: string, title: string, lines: string[], seal = '#b03a2e') {
  const W = 1024
  const H = 768
  const wrap = (g: CanvasRenderingContext2D, text: string, maxW: number) => {
    const out: string[] = []
    let cur = ''
    for (const w of text.split(' ')) {
      const t = cur ? `${cur} ${w}` : w
      if (g.measureText(t).width > maxW && cur) {
        out.push(cur)
        cur = w
      } else cur = t
    }
    if (cur) out.push(cur)
    return out
  }
  return canvasTexture(W, H, (g) => {
    const paper = g.createRadialGradient(W / 2, H / 2, 100, W / 2, H / 2, W * 0.7)
    paper.addColorStop(0, '#fdfaf2')
    paper.addColorStop(1, '#f1e8d4')
    g.fillStyle = paper
    g.fillRect(0, 0, W, H)
    // double gilt border
    g.strokeStyle = '#b8954a'
    g.lineWidth = 10
    g.strokeRect(34, 34, W - 68, H - 68)
    g.lineWidth = 2
    g.strokeRect(54, 54, W - 108, H - 108)
    g.fillStyle = '#3a2a1a'
    g.textAlign = 'center'
    g.font = '600 26px Georgia, serif'
    g.fillText(kicker.toUpperCase().split('').join(' '), W / 2, 140)
    g.font = '700 50px Georgia, serif'
    let y = 230
    for (const l of wrap(g, title, W - 220)) {
      g.fillText(l, W / 2, y)
      y += 60
    }
    g.fillStyle = '#5a4630'
    g.font = 'italic 32px Georgia, serif'
    y += 16
    for (const line of lines) {
      for (const l of wrap(g, line, W - 300)) {
        g.fillText(l, W / 2, y)
        y += 42
      }
    }
    // seal with ribbon
    g.fillStyle = seal
    g.beginPath()
    g.moveTo(W / 2 - 34, H - 150)
    g.lineTo(W / 2 - 52, H - 70)
    g.lineTo(W / 2 - 18, H - 92)
    g.lineTo(W / 2 + 18, H - 92)
    g.lineTo(W / 2 + 52, H - 70)
    g.lineTo(W / 2 + 34, H - 150)
    g.fill()
    g.fillStyle = '#c9a548'
    g.beginPath()
    g.arc(W / 2, H - 160, 46, 0, Math.PI * 2)
    g.fill()
    g.strokeStyle = '#a3822f'
    g.lineWidth = 4
    g.beginPath()
    g.arc(W / 2, H - 160, 36, 0, Math.PI * 2)
    g.stroke()
  })
}

/** Jeepney signboard. */
export function signboardTexture() {
  return canvasTexture(256, 64, (g) => {
    g.fillStyle = '#fff6d6'
    g.fillRect(0, 0, 256, 64)
    g.fillStyle = '#b8261b'
    g.textAlign = 'center'
    g.font = '800 24px Inter, sans-serif'
    g.fillText('LAPTOP – KWARTO', 128, 42)
  })
}

/* ---------- realism: surfaces & the view outside ---------- */

function rand(seed: number) {
  // small deterministic PRNG so textures look the same on every load
  return () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
}

function grain(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: () => number, alpha: number) {
  for (let i = 0; i < h / 2; i++) {
    const yy = y + r() * h
    g.strokeStyle = `rgba(40,20,5,${alpha * (0.3 + r() * 0.7)})`
    g.lineWidth = 0.5 + r() * 1.5
    g.beginPath()
    g.moveTo(x, yy)
    for (let xx = x; xx <= x + w; xx += 24) g.lineTo(xx, yy + Math.sin(xx / (40 + r() * 60)) * 2)
    g.stroke()
  }
}

/** Narra floor planks. */
export function floorTexture() {
  const t = canvasTexture(1024, 1024, (g) => {
    const r = rand(7)
    const plank = 128
    const tones = ['#9a5b2c', '#8c4f24', '#a5653a', '#93552a', '#7f4720']
    for (let row = 0; row < 1024 / plank; row++) {
      let x = -r() * 400
      while (x < 1024) {
        const len = 300 + r() * 400
        g.fillStyle = tones[Math.floor(r() * tones.length)]
        g.fillRect(x, row * plank, len, plank)
        grain(g, x, row * plank, len, plank, r, 0.18)
        g.fillStyle = 'rgba(30,15,5,.55)'
        g.fillRect(x, row * plank, 2, plank)
        x += len
      }
      g.fillStyle = 'rgba(30,15,5,.6)'
      g.fillRect(0, row * plank, 1024, 2)
    }
  })
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(3, 3)
  t.rotation = Math.PI / 2
  return t
}

/** Fine wood grain for furniture. */
export function woodTexture(base = '#8a4b22') {
  const t = canvasTexture(512, 512, (g) => {
    const r = rand(13)
    g.fillStyle = base
    g.fillRect(0, 0, 512, 512)
    grain(g, 0, 0, 512, 512, r, 0.22)
  })
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

/** Slightly uneven painted plaster. */
export function plasterTexture(base: string) {
  const t = canvasTexture(512, 512, (g) => {
    const r = rand(29)
    g.fillStyle = base
    g.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 6000; i++) {
      const v = r() > 0.5 ? 255 : 0
      g.fillStyle = `rgba(${v},${v},${v},${0.006 + r() * 0.01})`
      const s = 1 + r() * 3
      g.fillRect(r() * 512, r() * 512, s, s)
    }
  })
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(3, 2)
  return t
}

/** What you see through the window: Manila rooftops, power lines, sky. */
export function outsideTexture(night: boolean, rainy: boolean) {
  return canvasTexture(768, 384, (g) => {
    g.scale(0.75, 0.75)
    const r = rand(41)
    const sky = g.createLinearGradient(0, 0, 0, 512)
    if (night) {
      sky.addColorStop(0, '#0b1026')
      sky.addColorStop(0.7, '#2a2350')
      sky.addColorStop(1, '#5a3a55')
    } else if (rainy) {
      sky.addColorStop(0, '#8a939e')
      sky.addColorStop(1, '#c7ccd2')
    } else {
      sky.addColorStop(0, '#5aa0e0')
      sky.addColorStop(0.75, '#bfe0f5')
      sky.addColorStop(1, '#f5e6c8')
    }
    g.fillStyle = sky
    g.fillRect(0, 0, 1024, 512)
    // sun or moon
    g.fillStyle = night ? '#f3efd6' : rainy ? 'rgba(255,255,255,.0)' : '#fff6d8'
    g.beginPath()
    g.arc(760, 110, night ? 22 : 34, 0, Math.PI * 2)
    g.fill()
    if (night)
      for (let i = 0; i < 70; i++) {
        g.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.6})`
        g.fillRect(r() * 1024, r() * 260, 1.5, 1.5)
      }
    if (!night && !rainy) {
      g.fillStyle = 'rgba(255,255,255,.8)'
      for (let i = 0; i < 4; i++) {
        const cx = 100 + i * 240 + r() * 60
        const cy = 80 + r() * 90
        for (let k = 0; k < 5; k++) {
          g.beginPath()
          g.arc(cx + k * 22, cy + Math.sin(k) * 8, 22 + r() * 14, 0, Math.PI * 2)
          g.fill()
        }
      }
    }
    // far skyline
    for (let x = 0; x < 1024; ) {
      const w = 30 + r() * 70
      const h = 120 + r() * 180
      g.fillStyle = night ? '#1a1830' : rainy ? '#6f7680' : '#8aa0b8'
      g.fillRect(x, 512 - h - 60, w, h + 60)
      if (night)
        for (let wy = 512 - h - 50; wy < 470; wy += 14)
          for (let wx = x + 5; wx < x + w - 6; wx += 10)
            if (r() > 0.6) {
              g.fillStyle = r() > 0.5 ? '#ffd27a' : '#fff1c4'
              g.fillRect(wx, wy, 4, 6)
            }
      x += w + 4
    }
    // near rooftops (corrugated iron, a little rusty)
    for (let x = -20; x < 1024; ) {
      const w = 120 + r() * 120
      const top = 400 + r() * 50
      g.fillStyle = night ? '#2a2025' : ['#9b4a32', '#7a8a8f', '#b3683e', '#5f6f63'][Math.floor(r() * 4)]
      g.beginPath()
      g.moveTo(x, 512)
      g.lineTo(x, top + 20)
      g.lineTo(x + w / 2, top)
      g.lineTo(x + w, top + 20)
      g.lineTo(x + w, 512)
      g.fill()
      g.strokeStyle = 'rgba(0,0,0,.15)'
      for (let k = x + 4; k < x + w; k += 7) {
        g.beginPath()
        g.moveTo(k, top + 10)
        g.lineTo(k, 512)
        g.stroke()
      }
      x += w - 10
    }
    // power lines — every Manila window has them
    g.strokeStyle = night ? 'rgba(10,10,20,.9)' : 'rgba(30,30,30,.75)'
    g.lineWidth = 2
    for (let i = 0; i < 4; i++) {
      g.beginPath()
      g.moveTo(0, 190 + i * 14)
      g.quadraticCurveTo(512, 250 + i * 18, 1024, 175 + i * 12)
      g.stroke()
    }
    g.fillStyle = night ? '#141018' : '#4a3a2e'
    g.fillRect(150, 160, 10, 352)
    g.fillRect(120, 180, 70, 6)
    if (rainy) {
      g.strokeStyle = 'rgba(255,255,255,.35)'
      g.lineWidth = 1
      for (let i = 0; i < 220; i++) {
        const x = r() * 1024
        const y = r() * 512
        g.beginPath()
        g.moveTo(x, y)
        g.lineTo(x - 6, y + 22)
        g.stroke()
      }
    }
  })
}

/** Analog wall-clock face. */
export function clockFaceTexture() {
  return canvasTexture(256, 256, (g) => {
    g.fillStyle = '#f7f2e8'
    g.beginPath()
    g.arc(128, 128, 126, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#2a1a10'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = '600 26px Inter, sans-serif'
    for (let i = 1; i <= 12; i++) {
      const a = (i / 12) * Math.PI * 2 - Math.PI / 2
      g.fillText(String(i), 128 + Math.cos(a) * 96, 128 + Math.sin(a) * 96)
    }
    g.font = '500 12px Inter, sans-serif'
    g.fillStyle = '#8a6a4a'
    g.fillText('MANILA', 128, 170)
  })
}

/**
 * Derive a tangent-space normal map from a canvas texture's brightness (Sobel filter),
 * so grain, plank seams and plaster bumps catch the light. Built once at load; costs nothing per frame.
 */
export function normalMapFor(src: THREE.Texture, strength = 2) {
  const img = src.image as HTMLCanvasElement
  const w = img.width
  const h = img.height
  const data = img.getContext('2d')!.getImageData(0, 0, w, h).data
  const lum = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) lum[i] = (data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114) / 255
  const at = (x: number, y: number) => lum[((y + h) % h) * w + ((x + w) % w)]
  const out = document.createElement('canvas')
  out.width = w
  out.height = h
  const g = out.getContext('2d')!
  const px = g.createImageData(w, h)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1)) * strength
      const dy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1)) * strength
      const len = Math.hypot(dx, dy, 1)
      const i = (y * w + x) * 4
      px.data[i] = ((-dx / len) * 0.5 + 0.5) * 255
      px.data[i + 1] = ((dy / len) * 0.5 + 0.5) * 255
      px.data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255
      px.data[i + 3] = 255
    }
  g.putImageData(px, 0, 0)
  const t = new THREE.CanvasTexture(out)
  t.wrapS = src.wrapS
  t.wrapT = src.wrapT
  t.repeat.copy(src.repeat)
  t.rotation = src.rotation
  t.anisotropy = src.anisotropy
  return t
}

/* ---------- artistic in-room computer screens (risograph / Y2K print OS) ---------- */
// Engineered for InkEffect's two-tone halftone shader (and clean cobalt-on-paper in realtime):
//   - PAPER (#ffffff)  -> pure white paper (Day) / glowing warm cream (Night & Cozy)
//   - TINT  (#9fa5c2)  -> airy 45° risograph halftone field
//   - SHADE (#767ca6)  -> medium graphic halftone shading
//   - INK   (#0c0f38)  -> 100% solid unbroken cobalt blue (Day) / deep navy (Night)

const SCR_PAPER = '#ffffff'
const SCR_TINT = '#969cbb'
const SCR_SHADE = '#747aa4'
const SCR_INK = '#0c0f38'
const BAYBAYIN_KWARTO = 'ᜃ᜔ᜏᜇ᜔ᜆᜓ'

/** Four-point concave sparkle matching Poster.tsx & Stickers.tsx. */
function drawSparkle(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, fill: string, stroke?: string, lineW = 2.5) {
  const k = r * 0.14
  g.save()
  g.beginPath()
  g.moveTo(cx, cy - r)
  g.bezierCurveTo(cx + k, cy - r * 0.32, cx + r * 0.32, cy - k, cx + r, cy)
  g.bezierCurveTo(cx + r * 0.32, cy + k, cx + k, cy + r * 0.32, cx, cy + r)
  g.bezierCurveTo(cx - k, cy + r * 0.32, cx - r * 0.32, cy + k, cx - r, cy)
  g.bezierCurveTo(cx - r * 0.32, cy - k, cx - k, cy - r * 0.32, cx, cy - r)
  g.closePath()
  if (fill) {
    g.fillStyle = fill
    g.fill()
  }
  if (stroke) {
    g.strokeStyle = stroke
    g.lineWidth = lineW
    g.stroke()
  }
  g.restore()
}

/** Corner halftone dot aura (drawn explicitly so the risograph rhythm echoes the landing page). */
function drawCornerDots(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  originX: number,
  originY: number,
  maxDist: number,
  pitch = 16,
  maxR = 5.4,
) {
  g.save()
  g.fillStyle = SCR_INK
  const rowH = pitch * 0.866
  for (let row = 0, y = 0; y <= h + pitch; row++, y += rowH) {
    const xOff = (row % 2) * (pitch * 0.5)
    for (let x = -pitch + xOff; x <= w + pitch; x += pitch) {
      const d = Math.hypot(x - originX, y - originY) / maxDist
      if (d >= 1) continue
      const t = 1 - d
      const r = maxR * t * t
      if (r < 1.1) continue
      g.beginPath()
      g.arc(x, y, r, 0, Math.PI * 2)
      g.fill()
    }
  }
  g.restore()
}

/** Registration crosshair (+) from Y2K print / zine layouts. */
function drawCrosshair(g: CanvasRenderingContext2D, cx: number, cy: number, size: number, color = SCR_INK, lw = 2.5) {
  g.save()
  g.strokeStyle = color
  g.lineWidth = lw
  g.beginPath()
  g.moveTo(cx - size, cy)
  g.lineTo(cx + size, cy)
  g.moveTo(cx, cy - size)
  g.lineTo(cx, cy + size)
  g.stroke()
  g.restore()
}

/** Classic Y2K / Mac OS 9 striped window frame with hard ink offset shadow. */
function drawRetroWindow(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  title: string,
  badge?: string,
  titleH = 42,
  shadow = 10,
) {
  g.save()
  // hard print drop shadow
  g.fillStyle = SCR_INK
  g.fillRect(x + shadow, y + shadow, w, h)
  // paper interior + bold ink border
  g.fillStyle = SCR_PAPER
  g.fillRect(x, y, w, h)
  g.strokeStyle = SCR_INK
  g.lineWidth = 4
  g.strokeRect(x, y, w, h)

  // titlebar bottom rule
  g.beginPath()
  g.moveTo(x, y + titleH)
  g.lineTo(x + w, y + titleH)
  g.stroke()

  // classic Mac OS horizontal pinstripes across the titlebar
  g.lineWidth = 2.2
  const stripeLeft = x + 46
  const stripeRight = badge ? x + w - 134 : x + w - 16
  for (let sy = y + 10; sy <= y + titleH - 10; sy += 5.5) {
    g.beginPath()
    g.moveTo(stripeLeft, sy)
    g.lineTo(stripeRight, sy)
    g.stroke()
  }

  // left square close box
  g.fillStyle = SCR_PAPER
  g.fillRect(x + 12, y + 10, titleH - 20, titleH - 20)
  g.lineWidth = 3
  g.strokeRect(x + 12, y + 10, titleH - 20, titleH - 20)

  // centered title pill cutting cleanly through the stripes
  g.font = '700 17px "JetBrains Mono", monospace'
  const tw = g.measureText(title).width + 26
  const cx = (stripeLeft + stripeRight) / 2
  g.fillStyle = SCR_PAPER
  g.fillRect(cx - tw / 2, y + 5, tw, titleH - 10)
  g.fillStyle = SCR_INK
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(title, cx, y + titleH / 2 + 1)

  // optional right-hand inverted mode pill (WORK / LAB)
  if (badge) {
    const bw = 112
    const bh = titleH - 14
    const bx = x + w - bw - 10
    const by = y + 7
    g.fillStyle = SCR_INK
    g.beginPath()
    g.roundRect(bx, by, bw, bh, bh / 2)
    g.fill()
    g.fillStyle = SCR_PAPER
    g.font = '700 15px "JetBrains Mono", monospace'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(badge, bx + bw / 2, by + bh / 2 + 1)
  }
  g.restore()
}

/** Crisp top OS menubar. */
function drawMenubar(g: CanvasRenderingContext2D, w: number, leftItems: string[], rightText: string) {
  const h = 34
  g.save()
  g.fillStyle = SCR_INK
  g.fillRect(0, 0, w, h)
  drawSparkle(g, 22, h / 2, 10, SCR_PAPER)
  g.fillStyle = SCR_PAPER
  g.textBaseline = 'middle'
  g.textAlign = 'left'
  let x = 44
  leftItems.forEach((item, i) => {
    g.font = i === 0 ? '800 16px Inter, sans-serif' : '600 15px "JetBrains Mono", monospace'
    g.fillText(item, x, h / 2 + 1)
    x += g.measureText(item).width + 26
  })
  g.textAlign = 'right'
  g.font = '600 14px "JetBrains Mono", monospace'
  g.fillText(rightText, w - 18, h / 2 + 1)
  g.restore()
}

/** Small hand-drawn Y2K desktop icon (folder / doc / disc) on the paper desktop. */
function drawDesktopIcon(g: CanvasRenderingContext2D, cx: number, cy: number, kind: 'db' | 'cv' | 'lab', label: string) {
  g.save()
  g.fillStyle = SCR_INK
  g.strokeStyle = SCR_INK
  g.lineWidth = 3
  if (kind === 'db') {
    // stacked database cylinder with crisp paper bands
    g.fillStyle = SCR_PAPER
    g.fillRect(cx - 24, cy - 18, 48, 42)
    g.strokeRect(cx - 24, cy - 18, 48, 42)
    g.fillStyle = SCR_INK
    g.beginPath()
    g.ellipse(cx, cy - 18, 24, 9, 0, 0, Math.PI * 2)
    g.fill()
    g.beginPath()
    g.ellipse(cx, cy - 4, 24, 7, 0, 0, Math.PI)
    g.stroke()
    g.beginPath()
    g.ellipse(cx, cy + 10, 24, 7, 0, 0, Math.PI)
    g.stroke()
    g.beginPath()
    g.ellipse(cx, cy + 24, 24, 8, 0, 0, Math.PI)
    g.stroke()
  } else if (kind === 'cv') {
    // folded-corner print sheet
    g.fillStyle = SCR_INK
    g.fillRect(cx - 18, cy - 22, 42, 52)
    g.fillStyle = SCR_PAPER
    g.fillRect(cx - 22, cy - 26, 42, 52)
    g.strokeRect(cx - 22, cy - 26, 42, 52)
    g.fillStyle = SCR_INK
    g.fillRect(cx - 14, cy - 16, 26, 7)
    g.fillRect(cx - 14, cy - 3, 26, 3.5)
    g.fillRect(cx - 14, cy + 5, 20, 3.5)
    g.fillRect(cx - 14, cy + 13, 24, 3.5)
  } else {
    // CD-R / speech lab disc
    g.fillStyle = SCR_INK
    g.beginPath()
    g.arc(cx, cy, 26, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = SCR_PAPER
    g.beginPath()
    g.arc(cx, cy, 10, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = SCR_INK
    g.beginPath()
    g.arc(cx, cy, 4.5, 0, Math.PI * 2)
    g.fill()
  }
  // crisp inverted label tag underneath
  g.font = '700 12px "JetBrains Mono", monospace'
  const lw = g.measureText(label).width + 12
  g.fillStyle = SCR_INK
  g.fillRect(cx - lw / 2, cy + 34, lw, 19)
  g.fillStyle = SCR_PAPER
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(label, cx, cy + 44)
  g.restore()
}

/** The MacBook = the Lab: risograph Y2K research workstation for TagaBaybay & Corpus-Switch. */
export function codeEditorTexture() {
  const W = 1024
  const H = 640
  const draw = (g: CanvasRenderingContext2D) => {
    g.save()
    // 1. Paper desktop + risograph corner halftone dot fields
    g.fillStyle = SCR_PAPER
    g.fillRect(0, 0, W, H)
    drawCornerDots(g, W, H, W, 34, 420, 18, 6.2)
    drawCornerDots(g, W, H, 0, H, 360, 18, 5.8)

    // subtle halftone band on the far right desktop margin
    g.fillStyle = SCR_TINT
    g.fillRect(W - 96, 34, 96, H - 34)

    // top OS menubar
    drawMenubar(g, W, ['KWARTO LAB', 'NLP', 'AVSR'], 'MNL // CER 3.34%')

    // desktop registration marks + right icon
    drawCrosshair(g, W - 48, 224, 9)
    drawSparkle(g, W - 48, 290, 18, SCR_INK)
    drawSparkle(g, W - 26, 322, 8, SCR_PAPER, SCR_INK, 2)
    drawDesktopIcon(g, W - 48, 118, 'lab', 'AVSR.ISO')

    // 2. Main retro Y2K Lab window
    const wx = 32
    const wy = 56
    const ww = 860
    const wh = 532
    drawRetroWindow(g, wx, wy, ww, wh, 'TAGABAYBAY // NLP.LAB', '◆ LAB', 46, 12)

    // --- Hero header band inside the window ---
    const ix = wx + 24
    const iy = wy + 64
    const iw = ww - 48

    // Left: solid-ink poster block with bold "LAB" + Baybayin subtitle
    g.fillStyle = SCR_INK
    g.fillRect(ix, iy, 472, 134)
    drawSparkle(g, ix + 432, iy + 36, 22, SCR_PAPER)
    drawSparkle(g, ix + 398, iy + 64, 9, SCR_PAPER)

    g.fillStyle = SCR_PAPER
    g.textAlign = 'left'
    g.textBaseline = 'alphabetic'
    g.font = '400 58px "Rubik Mono One", Inter, sans-serif'
    g.fillText('LAB', ix + 24, iy + 78)

    g.font = '700 18px "JetBrains Mono", monospace'
    g.fillText('FILIPINO NLP · LOANWORDS', ix + 26, iy + 114)

    // Right: AVSR speech waveform box (nod to Corpus-Switch thesis & MiniDiscSticker)
    const ox = ix + 492
    const ow = iw - 492
    g.fillStyle = SCR_SHADE
    g.fillRect(ox, iy, ow, 134)
    g.strokeStyle = SCR_INK
    g.lineWidth = 3.5
    g.strokeRect(ox, iy, ow, 134)
    // inner paper oscilloscope panel
    g.fillStyle = SCR_PAPER
    g.fillRect(ox + 12, iy + 12, ow - 24, 78)
    g.strokeStyle = SCR_INK
    g.lineWidth = 2.5
    g.strokeRect(ox + 12, iy + 12, ow - 24, 78)
    // bold waveform bars
    const wave = [18, 36, 26, 54, 44, 60, 34, 52, 40, 28, 48, 32, 20, 42, 24]
    const barW = 10
    const gap = 8
    const totalW = wave.length * barW + (wave.length - 1) * gap
    const bx0 = ox + (ow - totalW) / 2
    g.fillStyle = SCR_INK
    wave.forEach((bh, i) => {
      g.beginPath()
      g.roundRect(bx0 + i * (barW + gap), iy + 51 - bh / 2, barW, bh, 3)
      g.fill()
    })
    // oscilloscope footer label
    g.fillStyle = SCR_INK
    g.fillRect(ox + 12, iy + 98, ow - 24, 24)
    g.fillStyle = SCR_PAPER
    g.font = '700 14px "JetBrains Mono", monospace'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText('AVSR · 11.3H TAGLISH', ox + ow / 2, iy + 111)

    // --- Section kicker bar ---
    const ky = iy + 158
    g.fillStyle = SCR_INK
    g.textAlign = 'left'
    g.textBaseline = 'middle'
    g.font = '700 17px "JetBrains Mono", monospace'
    g.fillText('$ cargo run -- nativize', ix, ky)
    g.textAlign = 'right'
    g.font = '400 20px "Noto Sans Tagalog", Inter, sans-serif'
    g.fillText(`${BAYBAYIN_KWARTO}  ·  KWF RULES`, ix + iw, ky)

    // dashed rule
    g.save()
    g.strokeStyle = SCR_INK
    g.lineWidth = 2.5
    g.setLineDash([8, 6])
    g.beginPath()
    g.moveTo(ix, ky + 20)
    g.lineTo(ix + iw, ky + 20)
    g.stroke()
    g.restore()

    // --- Big, high-contrast English -> Filipino nativization pairs ---
    const pairs: [string, string][] = [
      ['computer', 'kompyuter'],
      ['schedule', 'iskedyul'],
      ['traffic', 'trapik'],
      ['straight', 'istreyt'],
    ]
    let ry = ky + 36
    const rowH = 54
    pairs.forEach(([en, fil], i) => {
      // pure paper row interior so zero halftone dots ever collide with angled text
      g.fillStyle = SCR_PAPER
      g.fillRect(ix, ry, iw, rowH - 6)
      g.strokeStyle = SCR_INK
      g.lineWidth = 2.8
      g.strokeRect(ix, ry, iw, rowH - 6)

      // left index stamp (alternating solid / outlined for crisp print rhythm)
      g.fillStyle = i % 2 === 0 ? SCR_INK : SCR_PAPER
      g.fillRect(ix, ry, 54, rowH - 6)
      g.strokeStyle = SCR_INK
      g.lineWidth = 2.8
      g.strokeRect(ix, ry, 54, rowH - 6)
      g.fillStyle = i % 2 === 0 ? SCR_PAPER : SCR_INK
      g.font = '800 19px "JetBrains Mono", monospace'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText(`0${i + 1}`, ix + 27, ry + (rowH - 6) / 2 + 1)

      // English source word (extra-bold for angled laptop legibility)
      g.fillStyle = SCR_INK
      g.font = '800 28px "JetBrains Mono", monospace'
      g.textAlign = 'left'
      g.fillText(en, ix + 74, ry + (rowH - 6) / 2 + 1)

      // chunky graphic arrow
      const ax = ix + 322
      const ay = ry + (rowH - 6) / 2
      g.strokeStyle = SCR_INK
      g.lineWidth = 4.2
      g.beginPath()
      g.moveTo(ax, ay)
      g.lineTo(ax + 58, ay)
      g.moveTo(ax + 44, ay - 10)
      g.lineTo(ax + 58, ay)
      g.lineTo(ax + 44, ay + 10)
      g.stroke()

      // Filipino output in a bold inverted pill!
      const px = ix + 404
      const pw = i === 3 ? 286 : iw - 416
      g.fillStyle = SCR_INK
      g.beginPath()
      g.roundRect(px, ry + 5, pw, rowH - 16, 6)
      g.fill()
      g.fillStyle = SCR_PAPER
      g.font = '800 27px "JetBrains Mono", monospace'
      g.textAlign = 'left'
      g.fillText(fil, px + 20, ry + (rowH - 6) / 2 + 1)

      ry += rowH + 6
    })

    // --- Bottom footer bar inside window ---
    const fy = wy + wh - 46
    g.fillStyle = SCR_INK
    g.fillRect(wx, fy, ww, 46)
    drawSparkle(g, wx + 26, fy + 23, 11, SCR_PAPER)
    g.fillStyle = SCR_PAPER
    g.font = '700 17px "JetBrains Mono", monospace'
    g.textAlign = 'left'
    g.textBaseline = 'middle'
    g.fillText('IEEE TENCON 2026  ·  CER 3.34%  ·  CLICK TO TRY LIVE', wx + 50, fy + 24)

    // 3. Overlapping mini floating zine sticker-card (bottom-right)
    const mx = W - 246
    const my = H - 138
    drawRetroWindow(g, mx, my, 220, 112, 'THESIS', undefined, 28, 8)
    g.fillStyle = SCR_INK
    g.textAlign = 'left'
    g.textBaseline = 'alphabetic'
    g.font = '400 20px "Rubik Mono One", Inter, sans-serif'
    g.fillText('CORPUS', mx + 14, my + 58)
    g.font = '700 13.5px "JetBrains Mono", monospace'
    g.fillText('8,314 TAGLISH CLIPS', mx + 14, my + 81)
    g.fillText('AV-HuBERT · LoRA', mx + 14, my + 100)
    drawSparkle(g, mx + 192, my + 52, 12, SCR_INK)

    g.restore()
  }

  const tex = canvasTexture(W, H, draw)
  tex.anisotropy = 8
  const redraw = () => {
    const g = (tex.image as HTMLCanvasElement).getContext('2d')
    if (!g) return
    draw(g)
    tex.needsUpdate = true
  }
  if (document.fonts) {
    void Promise.allSettled([
      document.fonts.load('400 58px "Rubik Mono One"'),
      document.fonts.load('800 28px "JetBrains Mono"'),
      document.fonts.load('400 20px "Noto Sans Tagalog"', BAYBAYIN_KWARTO),
    ]).then(redraw)
  }
  return tex
}

/** The 27" monitor = Work: risograph Y2K print-zine desktop querying real projects from content.ts. */
export function monitorTexture() {
  const W = 1024
  const H = 576
  const rows = projects.filter(isPublicProject).slice(0, 6).map((p) => ({
    title: p.title,
    year: pub(p.year) || '—',
  }))

  const draw = (g: CanvasRenderingContext2D) => {
    g.save()
    // 1. Crisp paper desktop with risograph corner halftone dots
    g.fillStyle = SCR_PAPER
    g.fillRect(0, 0, W, H)
    drawCornerDots(g, W, H, W, H, 420, 17, 6.0)
    drawCornerDots(g, W, H, 0, 34, 340, 17, 5.2)

    // top OS menubar
    drawMenubar(g, W, ['KWARTO OS', 'WORK', 'SQL', 'CV'], 'MANILA · 14°N')

    // right desktop margin icons (reads immediately as a living computer desktop!)
    drawDesktopIcon(g, W - 54, 108, 'db', 'WORK.DB')
    drawDesktopIcon(g, W - 54, 214, 'cv', 'CV.PDF')
    drawCrosshair(g, W - 54, 304, 10)
    drawSparkle(g, W - 54, 356, 18, SCR_INK)
    drawSparkle(g, W - 30, 386, 8, SCR_PAPER, SCR_INK, 2)

    // 2. Main retro Y2K Work window
    const wx = 30
    const wy = 52
    const ww = 864
    const wh = 486
    drawRetroWindow(g, wx, wy, ww, wh, 'KWARTO_DB // PROJECTS.SQL', '● WORK', 44, 11)

    // --- Left Editorial Showcase Column (poster anchor!) ---
    const lx = wx + 22
    const ly = wy + 62
    const lw = 294
    const lh = wh - 122

    // bold solid-ink poster header block
    g.fillStyle = SCR_INK
    g.fillRect(lx, ly, lw, 120)
    drawSparkle(g, lx + lw - 34, ly + 32, 19, SCR_PAPER)
    drawSparkle(g, lx + lw - 62, ly + 56, 8, SCR_PAPER)

    g.fillStyle = SCR_PAPER
    g.textAlign = 'left'
    g.textBaseline = 'alphabetic'
    g.font = '400 44px "Rubik Mono One", Inter, sans-serif'
    g.fillText('WORK', lx + 18, ly + 66)
    g.font = '700 15px "JetBrains Mono", monospace'
    g.fillText('FULL-STACK · DATA · NLP', lx + 20, ly + 98)

    // Y2K wireframe cyber-globe / database orbit graphic over a halftone circle!
    const gx = lx + lw / 2
    const gy = ly + 226
    g.fillStyle = SCR_SHADE
    g.beginPath()
    g.arc(gx, gy, 80, 0, Math.PI * 2)
    g.fill()

    // crisp paper globe disc + meridians/parallels
    g.fillStyle = SCR_PAPER
    g.strokeStyle = SCR_INK
    g.lineWidth = 3.5
    g.beginPath()
    g.arc(gx, gy, 56, 0, Math.PI * 2)
    g.fill()
    g.stroke()

    g.lineWidth = 2.2
    g.beginPath()
    g.ellipse(gx, gy, 28, 56, 0, 0, Math.PI * 2)
    g.stroke()
    g.beginPath()
    g.ellipse(gx, gy, 56, 22, 0, 0, Math.PI * 2)
    g.stroke()
    g.beginPath()
    g.moveTo(gx - 56, gy)
    g.lineTo(gx + 56, gy)
    g.moveTo(gx, gy - 56)
    g.lineTo(gx, gy + 56)
    g.stroke()

    // tilted Y2K cyber orbit ring + orbiting sparkle
    g.save()
    g.translate(gx, gy)
    g.rotate(-0.36)
    g.lineWidth = 3.5
    g.beginPath()
    g.ellipse(0, 0, 86, 24, 0, 0, Math.PI * 2)
    g.stroke()
    g.restore()
    drawSparkle(g, gx + 68, gy - 44, 16, SCR_INK)
    drawSparkle(g, gx - 72, gy + 40, 12, SCR_PAPER, SCR_INK, 2.5)

    // bottom spec bar of left column (checkered border + count + Baybayin)
    const sq = 12
    const checkY = ly + lh - 46
    for (let x = lx, i = 0; x + sq <= lx + lw; x += sq, i++) {
      g.fillStyle = i % 2 === 0 ? SCR_INK : SCR_PAPER
      g.fillRect(x, checkY, sq, sq)
    }
    g.strokeStyle = SCR_INK
    g.lineWidth = 2.5
    g.strokeRect(lx, checkY, lw, sq)

    g.fillStyle = SCR_INK
    g.font = '700 15px "JetBrains Mono", monospace'
    g.textAlign = 'left'
    g.textBaseline = 'middle'
    g.fillText(`0${rows.length} SHIPPED`, lx + 2, checkY + 32)
    g.textAlign = 'right'
    g.font = '400 19px "Noto Sans Tagalog", Inter, sans-serif'
    g.fillText(BAYBAYIN_KWARTO, lx + lw - 2, checkY + 32)

    // Vertical column divider
    const divX = lx + lw + 20
    g.strokeStyle = SCR_INK
    g.lineWidth = 3
    g.beginPath()
    g.moveTo(divX, ly)
    g.lineTo(divX, ly + lh)
    g.stroke()

    // --- Right SQL + Projects Column ---
    const rx = divX + 20
    const rw = wx + ww - rx - 22

    // Crisp SQL query pill bar (large & legible!)
    g.fillStyle = SCR_INK
    g.beginPath()
    g.roundRect(rx, ly, 92, 34, 6)
    g.fill()
    g.fillStyle = SCR_PAPER
    g.font = '800 17px "JetBrains Mono", monospace'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText('SELECT', rx + 46, ly + 18)

    g.fillStyle = SCR_INK
    g.font = '700 19px "JetBrains Mono", monospace'
    g.textAlign = 'left'
    g.fillText('* FROM projects;', rx + 106, ly + 18)

    // Table header rule (pure paper + heavy double rule so zero halftone dots obscure labels)
    const thY = ly + 48
    g.fillStyle = SCR_PAPER
    g.fillRect(rx, thY, rw, 30)
    g.fillStyle = SCR_INK
    g.fillRect(rx, thY, rw, 3)
    g.fillRect(rx, thY + 28, rw, 3)
    g.font = '800 15px "JetBrains Mono", monospace'
    g.textAlign = 'left'
    g.fillText('#    PROJECT', rx + 12, thY + 16)
    g.textAlign = 'right'
    g.fillText('YEAR', rx + rw - 16, thY + 16)

    // Project rows — pure paper backing so every project title is 100% razor-sharp!
    let py = thY + 34
    const rowH = 44
    const cut = (t: string, n: number) => (t.length > n ? t.slice(0, n - 1) + '…' : t)
    rows.forEach((r, i) => {
      g.fillStyle = SCR_PAPER
      g.fillRect(rx, py, rw, rowH - 2)
      // crisp bottom hairline
      g.fillStyle = SCR_INK
      g.fillRect(rx, py + rowH - 2, rw, 2)

      // index badge (alternating solid / crisp outlined for print rhythm)
      const solidIdx = i % 2 === 0
      g.fillStyle = solidIdx ? SCR_INK : SCR_PAPER
      g.fillRect(rx + 8, py + 8, 34, 26)
      g.strokeStyle = SCR_INK
      g.lineWidth = 2.5
      g.strokeRect(rx + 8, py + 8, 34, 26)
      g.fillStyle = solidIdx ? SCR_PAPER : SCR_INK
      g.font = '800 14px "JetBrains Mono", monospace'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText(`0${i + 1}`, rx + 25, py + 22)

      // project title (BIG bold Inter on pure paper!)
      g.fillStyle = SCR_INK
      g.font = '800 22px Inter, sans-serif'
      g.textAlign = 'left'
      g.fillText(cut(r.title, 23), rx + 54, py + 22)

      // year pill on right
      const yw = 68
      const yx = rx + rw - yw - 8
      g.fillStyle = SCR_INK
      g.beginPath()
      g.roundRect(yx, py + 8, yw, 26, 13)
      g.fill()
      g.fillStyle = SCR_PAPER
      g.font = '700 14px "JetBrains Mono", monospace'
      g.textAlign = 'center'
      g.fillText(r.year, yx + yw / 2, py + 22)

      py += rowH + 2
    })

    // --- Full-width inverted CTA footer bar ---
    const fy = wy + wh - 44
    g.fillStyle = SCR_INK
    g.fillRect(wx, fy, ww, 44)
    drawSparkle(g, wx + 26, fy + 22, 11, SCR_PAPER)
    g.fillStyle = SCR_PAPER
    g.font = '700 17px "JetBrains Mono", monospace'
    g.textAlign = 'left'
    g.textBaseline = 'middle'
    g.fillText('CLICK SCREEN TO ENTER  —  PROJECTS · RÉSUMÉ · CREDENTIALS', wx + 50, fy + 23)

    // 3. Overlapping mini Y2K barcode sticker tag (bottom-right desktop corner)
    const bx = W - 216
    const by = H - 102
    g.fillStyle = SCR_INK
    g.fillRect(bx + 7, by + 7, 192, 78)
    g.fillStyle = SCR_PAPER
    g.fillRect(bx, by, 192, 78)
    g.strokeStyle = SCR_INK
    g.lineWidth = 3.5
    g.strokeRect(bx, by, 192, 78)
    g.fillStyle = SCR_INK
    g.fillRect(bx, by, 192, 22)
    g.fillStyle = SCR_PAPER
    g.font = '700 12px "JetBrains Mono", monospace'
    g.textAlign = 'left'
    g.textBaseline = 'middle'
    g.fillText('CAT.014', bx + 10, by + 11)
    g.textAlign = 'right'
    g.fillText('★ MNL // 01', bx + 182, by + 11)
    // crisp barcode bars
    const bars = [
      [14, 5], [23, 3], [30, 7], [42, 3], [49, 4], [58, 8], [71, 3], [78, 5],
      [88, 3], [95, 7], [107, 4], [115, 3], [122, 8], [135, 3], [142, 6], [153, 3],
      [160, 7], [172, 5],
    ]
    g.fillStyle = SCR_INK
    bars.forEach(([ox, bw]) => g.fillRect(bx + ox, by + 30, bw, 28))
    g.font = '700 11px "JetBrains Mono", monospace'
    g.textAlign = 'center'
    g.fillText('KW-2027-MNL', bx + 96, by + 68)

    g.restore()
  }

  const tex = canvasTexture(W, H, draw)
  tex.anisotropy = 8
  const redraw = () => {
    const g = (tex.image as HTMLCanvasElement).getContext('2d')
    if (!g) return
    draw(g)
    tex.needsUpdate = true
  }
  if (document.fonts) {
    void Promise.allSettled([
      document.fonts.load('400 44px "Rubik Mono One"'),
      document.fonts.load('800 22px Inter'),
      document.fonts.load('700 19px "JetBrains Mono"'),
      document.fonts.load('400 19px "Noto Sans Tagalog"', BAYBAYIN_KWARTO),
    ]).then(redraw)
  }
  return tex
}

/** Keycaps for the low-profile keyboard (white keys on aluminium). */
export function keyboardTexture() {
  return canvasTexture(1024, 282, (g) => {
    g.fillStyle = '#b9bdc2'
    g.fillRect(0, 0, 1024, 282)
    const rows: number[][] = [
      Array(14).fill(1),
      [1.5, ...Array(12).fill(1), 1.5],
      [1.8, ...Array(11).fill(1), 2.2],
      [2.3, ...Array(10).fill(1), 2.7],
      [1, 1, 1.3, 1.3, 5.2, 1.3, 1, 1, 1, 1],
    ]
    const unit = 1004 / 15
    rows.forEach((row, r) => {
      const total = row.reduce((a, b) => a + b, 0)
      const scale = 15 / total
      let x = 10
      row.forEach((wUnits) => {
        const w = wUnits * unit * scale
        g.fillStyle = '#fbfbfa'
        g.beginPath()
        g.roundRect(x + 3, 10 + r * 54, w - 6, 46, 6)
        g.fill()
        g.fillStyle = 'rgba(0,0,0,.06)'
        g.fillRect(x + 3, 10 + r * 54 + 40, w - 6, 6)
        x += w
      })
    })
  })
}
