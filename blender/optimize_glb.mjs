/**
 * Ink-only offline optimizer for site/public/room/room_baked.glb.
 *
 * Since the room renders purely as a two-tone halftone ink print (unlit MeshBasicMaterial +
 * depth-buffer edge detection in InkEffect.ts), this optimizer strips everything Ink never uses:
 *   1. Drops ALL opaque color textures (wood, plaster, floor, inabel, etc.) and ALL NORMAL attributes.
 *   2. Drops TEXCOORD_0 on all solid/opaque meshes (kept only on alpha cutouts, live_*, and screens).
 *   3. Bakes monochrome Ink luminance straight into COLOR_0 and collapses all matte/glossy/metallic
 *      surfaces into unified buckets (slashing draw calls & materials ~4x further).
 *   4. Packs alpha-cutout masks (plant leaves) and pre-baked TMDB film posters into grayscale WebP
 *      atlases, and embeds grayscale WebPs for corkboard, monitor, and laptop screens (V-flipped for glTF).
 *   5. Preserves exact node names, transforms, anim_* pivots, clk_* origins, cutaway_* tags, emit_*
 *      nodes, and full 16-bit TEXCOORD_1 lightmap UVs with Meshopt compression.
 *
 * Usage:
 *   node optimize_glb.mjs [input.glb] [output.glb]
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Document, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression, EXTTextureWebP, KHRTextureTransform } from '@gltf-transform/extensions'
import { dedup, dequantize, meshopt, prune, quantize } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import sharp from 'sharp'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DEFAULT_GLB = path.resolve(__dirname, '../site/public/room/room_baked.glb')
const RAW_GLB = path.resolve(__dirname, 'room_baked_raw.glb')
const BAKED_TEX_DIR = path.resolve(__dirname, 'baked_textures')
const GUITAR_PATCH_GLB = path.resolve(__dirname, 'guitar_patch.glb')
const CLI_IN = process.argv[2] ? path.resolve(process.argv[2]) : null
const OUT_PATH = process.argv[3] ? path.resolve(process.argv[3]) : DEFAULT_GLB

const ATLAS_PAD = 8

// ---------------------------------------------------------------------------
// Minimal 4x4 column-major matrix math (glTF / Three.js convention)
// ---------------------------------------------------------------------------
function mat4Identity() {
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
}

function mat4Mul(a, b) {
  const out = new Array(16)
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] =
        a[0 * 4 + r] * b[c * 4 + 0] +
        a[1 * 4 + r] * b[c * 4 + 1] +
        a[2 * 4 + r] * b[c * 4 + 2] +
        a[3 * 4 + r] * b[c * 4 + 3]
    }
  }
  return out
}

function mat4Invert(m) {
  const inv = new Array(16)
  inv[0] = m[5] * m[10] * m[15] - m[5] * m[11] * m[14] - m[9] * m[6] * m[15] + m[9] * m[7] * m[14] + m[13] * m[6] * m[11] - m[13] * m[7] * m[10]
  inv[4] = -m[4] * m[10] * m[15] + m[4] * m[11] * m[14] + m[8] * m[6] * m[15] - m[8] * m[7] * m[14] - m[12] * m[6] * m[11] + m[12] * m[7] * m[10]
  inv[8] = m[4] * m[9] * m[15] - m[4] * m[11] * m[13] - m[8] * m[5] * m[15] + m[8] * m[7] * m[13] + m[12] * m[5] * m[11] - m[12] * m[7] * m[9]
  inv[12] = -m[4] * m[9] * m[14] + m[4] * m[10] * m[13] + m[8] * m[5] * m[14] - m[8] * m[6] * m[13] - m[12] * m[5] * m[10] + m[12] * m[6] * m[9]
  inv[1] = -m[1] * m[10] * m[15] + m[1] * m[11] * m[14] + m[9] * m[2] * m[15] - m[9] * m[3] * m[14] - m[13] * m[2] * m[11] + m[13] * m[3] * m[10]
  inv[5] = m[0] * m[10] * m[15] - m[0] * m[11] * m[14] - m[8] * m[2] * m[15] + m[8] * m[3] * m[14] + m[12] * m[2] * m[11] - m[12] * m[3] * m[10]
  inv[9] = -m[0] * m[9] * m[15] + m[0] * m[11] * m[13] + m[8] * m[1] * m[15] - m[8] * m[3] * m[13] - m[12] * m[1] * m[11] + m[12] * m[3] * m[9]
  inv[13] = m[0] * m[9] * m[14] - m[0] * m[10] * m[13] - m[8] * m[1] * m[14] + m[8] * m[2] * m[13] + m[12] * m[1] * m[10] - m[12] * m[2] * m[9]
  inv[2] = m[1] * m[6] * m[15] - m[1] * m[7] * m[14] - m[5] * m[2] * m[15] + m[5] * m[3] * m[14] + m[13] * m[2] * m[7] - m[13] * m[3] * m[6]
  inv[6] = -m[0] * m[6] * m[15] + m[0] * m[7] * m[14] + m[4] * m[2] * m[15] - m[4] * m[3] * m[14] - m[12] * m[2] * m[7] + m[12] * m[3] * m[6]
  inv[10] = m[0] * m[5] * m[15] - m[0] * m[7] * m[13] - m[4] * m[1] * m[15] + m[4] * m[3] * m[13] + m[12] * m[1] * m[7] - m[12] * m[3] * m[5]
  inv[14] = -m[0] * m[5] * m[14] + m[0] * m[6] * m[13] + m[4] * m[1] * m[14] - m[4] * m[2] * m[13] - m[12] * m[1] * m[6] + m[12] * m[2] * m[5]
  inv[3] = -m[1] * m[6] * m[11] + m[1] * m[7] * m[10] + m[5] * m[2] * m[11] - m[5] * m[3] * m[10] - m[9] * m[2] * m[7] + m[9] * m[3] * m[6]
  inv[7] = m[0] * m[6] * m[11] - m[0] * m[7] * m[10] - m[4] * m[2] * m[11] + m[4] * m[3] * m[10] + m[8] * m[2] * m[7] - m[8] * m[3] * m[6]
  inv[11] = -m[0] * m[5] * m[11] + m[0] * m[7] * m[9] + m[4] * m[1] * m[11] - m[4] * m[3] * m[9] - m[8] * m[1] * m[7] + m[8] * m[3] * m[5]
  inv[15] = m[0] * m[5] * m[10] - m[0] * m[6] * m[9] - m[4] * m[1] * m[10] + m[4] * m[2] * m[9] + m[8] * m[1] * m[6] - m[8] * m[2] * m[5]
  let det = m[0] * inv[0] + m[1] * inv[4] + m[2] * inv[8] + m[3] * inv[12]
  if (Math.abs(det) < 1e-12) throw new Error('Singular matrix')
  det = 1 / det
  for (let i = 0; i < 16; i++) inv[i] *= det
  return inv
}

function mat3Det(m) {
  return (
    m[0] * (m[5] * m[10] - m[6] * m[9]) -
    m[4] * (m[1] * m[10] - m[2] * m[9]) +
    m[8] * (m[1] * m[6] - m[2] * m[5])
  )
}

function decomposeMat4(m) {
  const tx = m[12], ty = m[13], tz = m[14]
  let sx = Math.hypot(m[0], m[1], m[2])
  const sy = Math.hypot(m[4], m[5], m[6])
  const sz = Math.hypot(m[8], m[9], m[10])
  if (mat3Det(m) < 0) sx = -sx
  const invSX = sx ? 1 / sx : 0
  const invSY = sy ? 1 / sy : 0
  const invSZ = sz ? 1 / sz : 0
  const m00 = m[0] * invSX, m10 = m[1] * invSX, m20 = m[2] * invSX
  const m01 = m[4] * invSY, m11 = m[5] * invSY, m21 = m[6] * invSY
  const m02 = m[8] * invSZ, m12 = m[9] * invSZ, m22 = m[10] * invSZ
  const trace = m00 + m11 + m22
  let qx, qy, qz, qw
  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1.0)
    qw = 0.25 / s
    qx = (m21 - m12) * s
    qy = (m02 - m20) * s
    qz = (m10 - m01) * s
  } else if (m00 > m11 && m00 > m22) {
    const s = 2.0 * Math.sqrt(1.0 + m00 - m11 - m22)
    qw = (m21 - m12) / s
    qx = 0.25 * s
    qy = (m01 + m10) / s
    qz = (m02 + m20) / s
  } else if (m11 > m22) {
    const s = 2.0 * Math.sqrt(1.0 + m11 - m00 - m22)
    qw = (m02 - m20) / s
    qx = (m01 + m10) / s
    qy = 0.25 * s
    qz = (m12 + m21) / s
  } else {
    const s = 2.0 * Math.sqrt(1.0 + m22 - m00 - m11)
    qw = (m10 - m01) / s
    qx = (m02 + m20) / s
    qy = (m12 + m21) / s
    qz = 0.25 * s
  }
  return { translation: [tx, ty, tz], rotation: [qx, qy, qz, qw], scale: [sx, sy, sz] }
}

// ---------------------------------------------------------------------------
// MaxRects packer with edge-extended bleed padding (grayscale WebP output)
// ---------------------------------------------------------------------------
function packRects(items, atlasW, atlasH, pad) {
  const sorted = [...items].sort((a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h) || b.w * b.h - a.w * a.h)
  const free = [{ x: 0, y: 0, w: atlasW, h: atlasH }]
  const placements = new Map()

  for (const it of sorted) {
    const pw = it.w + pad * 2
    const ph = it.h + pad * 2
    let bestIdx = -1
    let bestShort = Infinity
    let bestLong = Infinity
    for (let i = 0; i < free.length; i++) {
      const f = free[i]
      if (pw <= f.w && ph <= f.h) {
        const s = Math.min(f.w - pw, f.h - ph)
        const l = Math.max(f.w - pw, f.h - ph)
        if (s < bestShort || (s === bestShort && l < bestLong)) {
          bestShort = s
          bestLong = l
          bestIdx = i
        }
      }
    }
    if (bestIdx === -1) return null
    const chosen = free[bestIdx]
    const used = { x: chosen.x, y: chosen.y, w: pw, h: ph }
    placements.set(it.key, { x: used.x + pad, y: used.y + pad, w: it.w, h: it.h, px: used.x, py: used.y, pw, ph })

    const nextFree = []
    for (const f of free) {
      if (used.x >= f.x + f.w || used.x + used.w <= f.x || used.y >= f.y + f.h || used.y + used.h <= f.y) {
        nextFree.push(f)
        continue
      }
      if (used.x > f.x) nextFree.push({ x: f.x, y: f.y, w: used.x - f.x, h: f.h })
      if (used.x + used.w < f.x + f.w) nextFree.push({ x: used.x + used.w, y: f.y, w: f.x + f.w - (used.x + used.w), h: f.h })
      if (used.y > f.y) nextFree.push({ x: f.x, y: f.y, w: f.w, h: used.y - f.y })
      if (used.y + used.h < f.y + f.h) nextFree.push({ x: f.x, y: used.y + used.h, w: f.w, h: f.y + f.h - (used.y + used.h) })
    }
    free.length = 0
    for (let i = 0; i < nextFree.length; i++) {
      const a = nextFree[i]
      let contained = false
      for (let j = 0; j < nextFree.length; j++) {
        if (i === j) continue
        const b = nextFree[j]
        if (a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h) {
          contained = true
          break
        }
      }
      if (!contained) free.push(a)
    }
  }
  return placements
}

async function buildAtlas(entries, atlasW, atlasH, pad, hasAlpha, brightLift = false) {
  const placements = packRects(entries, atlasW, atlasH, pad)
  if (!placements) throw new Error(`Atlas ${atlasW}x${atlasH} too small for ${entries.length} tiles`)

  const ch = hasAlpha ? 4 : 3
  const canvas = Buffer.alloc(atlasW * atlasH * ch, 0)

  for (const e of entries) {
    const p = placements.get(e.key)
    const srcInput = e.buf ?? Buffer.from(e.tex.getImage())
    let pipe = sharp(srcInput)
      .resize(e.w, e.h, { fit: 'fill', kernel: sharp.kernel.lanczos3 })
      .modulate({ saturation: 0, brightness: brightLift ? 1.22 : 1 })
    if (e.flipY) pipe = pipe.flip()
    if (brightLift) pipe = pipe.gamma(1.45)
    const raw = await pipe.ensureAlpha().raw().toBuffer()

    for (let dy = -pad; dy < e.h + pad; dy++) {
      const sy = Math.min(e.h - 1, Math.max(0, dy))
      const dstY = p.y + dy
      for (let dx = -pad; dx < e.w + pad; dx++) {
        const sx = Math.min(e.w - 1, Math.max(0, dx))
        const dstX = p.x + dx
        const srcOff = (sy * e.w + sx) * 4
        const dstOff = (dstY * atlasW + dstX) * ch
        canvas[dstOff] = raw[srcOff]
        canvas[dstOff + 1] = raw[srcOff + 1]
        canvas[dstOff + 2] = raw[srcOff + 2]
        if (hasAlpha) canvas[dstOff + 3] = raw[srcOff + 3]
      }
    }
  }

  const webpBuf = await sharp(canvas, { raw: { width: atlasW, height: atlasH, channels: ch } })
    .webp({ quality: 84, alphaQuality: 92, effort: 5 })
    .toBuffer()

  return { webpBuf, placements, atlasW, atlasH }
}

function getWorldBounds(node) {
  const m = node.getWorldMatrix()
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (const p of node.getMesh().listPrimitives()) {
    const pos = p.getAttribute('POSITION')
    const v = [0, 0, 0]
    for (let i = 0; i < pos.getCount(); i++) {
      pos.getElement(i, v)
      const x = m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12]
      const y = m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13]
      const z = m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]
      if (x < min[0]) min[0] = x
      if (y < min[1]) min[1] = y
      if (z < min[2]) min[2] = z
      if (x > max[0]) max[0] = x
      if (y > max[1]) max[1] = y
      if (z > max[2]) max[2] = z
    }
  }
  return { min, max, dims: [max[0] - min[0], max[1] - min[1], max[2] - min[2]] }
}

function getAncestors(node) {
  const out = []
  for (let cur = node; cur; cur = cur.getParentNode()) out.push(cur)
  return out
}

/** Perceptual monochrome ink tone baked into COLOR_0 (keeps wood/accents distinct without crushing shadows). */
function inkLuminance(srcMat) {
  const hasTex = !!srcMat?.getBaseColorTexture()
  if (hasTex) return 0.90
  const c = srcMat?.getBaseColorFactor() ?? [1, 1, 1, 1]
  const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
  const srgbL = Math.pow(Math.max(0, Math.min(1, l)), 1 / 2.2)
  return 0.20 + 0.80 * srgbL
}

// ---------------------------------------------------------------------------
// Main pipeline
// ---------------------------------------------------------------------------
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready])

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    'meshopt.decoder': MeshoptDecoder,
    'meshopt.encoder': MeshoptEncoder,
  })

const isAlreadyOptimized = (doc) =>
  doc.getRoot().listMaterials().some((m) => m.getName().startsWith('ink_solid')) ||
  doc.getRoot().listTextures().some((t) => t.getName() === 'room_atlas_opaque' || t.getName() === 'room_atlas_alpha')

let IN_PATH = CLI_IN
if (!IN_PATH) {
  if (fs.existsSync(DEFAULT_GLB)) {
    const probe = await io.read(DEFAULT_GLB)
    if (!isAlreadyOptimized(probe)) {
      fs.copyFileSync(DEFAULT_GLB, RAW_GLB)
      IN_PATH = RAW_GLB
    } else if (fs.existsSync(RAW_GLB)) {
      IN_PATH = RAW_GLB
    } else {
      throw new Error(`Refusing to double-optimize ${DEFAULT_GLB} and ${RAW_GLB} is missing.`)
    }
  } else if (fs.existsSync(RAW_GLB)) {
    IN_PATH = RAW_GLB
  } else {
    throw new Error(`No input GLB found at ${DEFAULT_GLB} or ${RAW_GLB}`)
  }
}

const origBytes = fs.statSync(IN_PATH).size
const srcDoc = await io.read(IN_PATH)
if (isAlreadyOptimized(srcDoc)) {
  throw new Error(`Input GLB (${IN_PATH}) is already optimized. Pass the raw Blender export instead.`)
}
await srcDoc.transform(dequantize())

const srcRoot = srcDoc.getRoot()
const srcScene = srcRoot.listScenes()[0]

const origStats = {
  nodes: srcRoot.listNodes().length,
  meshes: srcRoot.listMeshes().length,
  materials: srcRoot.listMaterials().length,
  textures: srcRoot.listTextures().length,
  bytes: origBytes,
}

// Readable printed/graphic textures to preserve in Ink mode (packed into one compact grayscale WebP atlas).
// Generic surface noise (wood, plaster, floor, bark, pots, nightstand) stays stripped.
const PRINT_TEX_SIZES = {
  Image_21: [768, 576], // Certificate 1 (crisp when zoomed in via clk_credentials)
  Image_22: [768, 576], // Certificate 2 (crisp when zoomed in via clk_credentials)
  Image_17: [320, 452], // Printed research paper on desk
  Image_16: [512, 141], // Keyboard keycaps
  Image_13: [384, 300], // Clapperboard slate
  Image_14: [192, 24],  // Clapperboard top stripes
  Image_18: [384, 96],  // Jeepney side graphic 1
  Image_19: [384, 96],  // Jeepney side graphic 2
  Image_20: [256, 64],  // Jeepney signboard ("LAPTOP - KWARTO")
  Image_23: [224, 224], // Wall clock face ("1..12 MANILA")
  Image_8: [112, 132],  // Fairy-light polaroid 1
  Image_9: [112, 132],  // Fairy-light polaroid 2
  Image_10: [112, 132], // Fairy-light polaroid 3
  Image_11: [112, 132], // Fairy-light polaroid 4
}

// Optional baked overrides for wall certificates (rendered fresh from content.ts by bake_textures.mjs)
const readBakedPngEarly = (name) => {
  const p = path.join(BAKED_TEX_DIR, name)
  return fs.existsSync(p) ? fs.readFileSync(p) : null
}
const CERT_OVERRIDES = {
  Image_21: readBakedPngEarly('cert_0.png'),
  Image_22: readBakedPngEarly('cert_1.png'),
}

// 1. Collect alpha-cutout textures (plant leaves + chair weave) AND readable print textures;
// all generic opaque surface textures (wood, plaster, floor, bark, pots) are dropped!
const cutoutTexInfo = new Map()
const printAtlasTiles = []
const printTexSeen = new Set()
srcScene.traverse((node) => {
  const mesh = node.getMesh()
  if (!mesh || node.getName().startsWith('nobake_')) return
  for (const p of mesh.listPrimitives()) {
    const mat = p.getMaterial()
    const tex = mat?.getBaseColorTexture()
    if (!tex) continue
    const tName = tex.getName()
    if (PRINT_TEX_SIZES[tName] && !printTexSeen.has(tex)) {
      printTexSeen.add(tex)
      const [tw, th] = PRINT_TEX_SIZES[tName]
      const overrideBuf = CERT_OVERRIDES[tName]
      printAtlasTiles.push({ key: tex, tex, buf: overrideBuf ?? undefined, flipY: !!overrideBuf, w: tw, h: th })
      continue
    }
    const cutout = mat.getAlphaMode() === 'MASK' || mat.getName().startsWith('hd_mesh')
    if (!cutout) continue
    const info = mat.getBaseColorTextureInfo()
    const hasXf = !!info?.getExtension('KHR_texture_transform')
    if (!cutoutTexInfo.has(tex)) {
      const [w, h] = tex.getSize() || [256, 256]
      cutoutTexInfo.set(tex, { tex, name: tName, w, h, hasXf, minU: Infinity, maxU: -Infinity, minV: Infinity, maxV: -Infinity })
    }
    const rec = cutoutTexInfo.get(tex)
    if (hasXf) rec.hasXf = true
    const uv = p.getAttribute('TEXCOORD_0')
    if (uv) {
      const v = [0, 0]
      for (let i = 0; i < uv.getCount(); i++) {
        uv.getElement(i, v)
        if (v[0] < rec.minU) rec.minU = v[0]
        if (v[0] > rec.maxU) rec.maxU = v[0]
        if (v[1] < rec.minV) rec.minV = v[1]
        if (v[1] > rec.maxV) rec.maxV = v[1]
      }
    }
  }
})

const alphaAtlasTiles = []
const standaloneCutoutSet = new Set()
for (const rec of cutoutTexInfo.values()) {
  const inUnit = !rec.hasXf && rec.minU >= -0.02 && rec.maxU <= 1.02 && rec.minV >= -0.02 && rec.maxV <= 1.02
  if (!inUnit) {
    standaloneCutoutSet.add(rec.tex)
  } else {
    alphaAtlasTiles.push({ key: rec.tex, tex: rec.tex, w: Math.min(rec.w, 240), h: Math.min(rec.h, 240) })
  }
}

const alphaAtlas = alphaAtlasTiles.length ? await buildAtlas(alphaAtlasTiles, 512, 256, ATLAS_PAD, true) : null
const printAtlas = printAtlasTiles.length ? await buildAtlas(printAtlasTiles, 2048, 1024, ATLAS_PAD, false) : null

// Build output document
const outDoc = new Document()
outDoc.createExtension(EXTTextureWebP).setRequired(true)
const xfExt = outDoc.createExtension(KHRTextureTransform)
const outBuf = outDoc.createBuffer()
const outScene = outDoc.createScene('Scene')

const outAlphaAtlasTex = alphaAtlas
  ? outDoc.createTexture('room_atlas_alpha').setMimeType('image/webp').setImage(alphaAtlas.webpBuf)
  : null
const outPrintAtlasTex = printAtlas
  ? outDoc.createTexture('room_atlas_print').setMimeType('image/webp').setImage(printAtlas.webpBuf)
  : null

const standaloneTexMap = new Map()
for (const srcTex of standaloneCutoutSet) {
  const buf = await sharp(Buffer.from(srcTex.getImage()))
    .modulate({ saturation: 0 })
    .ensureAlpha()
    .webp({ quality: 84, alphaQuality: 92, effort: 5 })
    .toBuffer()
  standaloneTexMap.set(srcTex, outDoc.createTexture(srcTex.getName()).setMimeType('image/webp').setImage(buf))
}

// Pre-baked runtime textures (grayscale WebP for Ink mode)
const readBakedPng = (name) => {
  const p = path.join(BAKED_TEX_DIR, name)
  return fs.existsSync(p) ? fs.readFileSync(p) : null
}
const posterPngs = [0, 1, 2, 3].map((i) => readBakedPng(`poster_${i}.png`))
const posterAtlas = posterPngs.every(Boolean)
  ? await buildAtlas(
      posterPngs.map((buf, i) => ({ key: i, buf, w: 256, h: 384 })),
      544,
      800,
      ATLAS_PAD,
      false,
      true,
    )
  : null
const outPosterAtlasTex = posterAtlas
  ? outDoc.createTexture('room_atlas_posters').setMimeType('image/webp').setImage(posterAtlas.webpBuf)
  : null

const toGrayWebp = (buf, quality) => sharp(buf).modulate({ saturation: 0 }).webp({ quality, effort: 5 }).toBuffer()

const corkPng = readBakedPng('corkboard.png')
const outCorkTex = corkPng
  ? outDoc.createTexture('room_live_cork').setMimeType('image/webp').setImage(await toGrayWebp(corkPng, 84))
  : null

const monitorPng = readBakedPng('screen_monitor.png')
const outMonitorTex = monitorPng
  ? outDoc.createTexture('room_screen_monitor').setMimeType('image/webp').setImage(await toGrayWebp(monitorPng, 92))
  : null

const laptopPng = readBakedPng('screen_laptop.png')
const outLaptopTex = laptopPng
  ? outDoc.createTexture('room_screen_laptop').setMimeType('image/webp').setImage(await toGrayWebp(laptopPng, 92))
  : null

const livePosterSpec = outPosterAtlasTex
  ? {
      key: 'live_posters',
      name: 'live_posters',
      color: [1, 1, 1, 1],
      doubleSided: false,
      alphaMode: 'OPAQUE',
      outTex: outPosterAtlasTex,
      clamp: true,
      xf: null,
      atlasPlacement: null,
      bakeColor: true,
      whiteColor: true,
      dropUV0: false,
    }
  : null

// Shared material registry
const outMatCache = new Map()
function getOrCreateOutMaterial(spec) {
  const hit = outMatCache.get(spec.key)
  if (hit) return hit
  const m = outDoc.createMaterial(spec.name)
  m.setBaseColorFactor(spec.color)
  m.setRoughnessFactor(1)
  m.setMetallicFactor(0)
  m.setDoubleSided(spec.doubleSided)
  if (spec.alphaMode === 'MASK') {
    m.setAlphaMode('MASK')
    m.setAlphaCutoff(spec.alphaCutoff ?? 0.5)
  } else if (spec.alphaMode === 'BLEND') {
    m.setAlphaMode('BLEND')
  }
  if (spec.outTex) {
    m.setBaseColorTexture(spec.outTex)
    const ti = m.getBaseColorTextureInfo()
    ti.setWrapS(spec.clamp ? 33071 : 10497)
    ti.setWrapT(spec.clamp ? 33071 : 10497)
    if (spec.xf) {
      const ext = xfExt.createTransform()
      if (spec.xf.offset) ext.setOffset(spec.xf.offset)
      if (spec.xf.scale) ext.setScale(spec.xf.scale)
      if (spec.xf.rotation) ext.setRotation(spec.xf.rotation)
      ti.setExtension('KHR_texture_transform', ext)
    }
  }
  outMatCache.set(spec.key, m)
  return m
}

function makeMaterialSpec(srcMat) {
  const name = srcMat?.getName() || 'mat'
  if (name.startsWith('glass')) {
    return {
      key: 'glass',
      name: 'glass',
      color: [0.85, 0.85, 0.85, 0.25],
      doubleSided: true,
      alphaMode: 'BLEND',
      outTex: null,
      atlasPlacement: null,
      bakeColor: false,
      dropUV0: true,
    }
  }

  const srcTex = srcMat?.getBaseColorTexture() ?? null
  const cutout = srcMat?.getAlphaMode() === 'MASK' || name.startsWith('hd_mesh')
  const doubleSided = cutout || !!srcMat?.getDoubleSided()

  if (srcTex && printAtlas?.placements.has(srcTex)) {
    const placement = printAtlas.placements.get(srcTex)
    return {
      key: doubleSided ? 'ink_print_atlas_ds' : 'ink_print_atlas',
      name: doubleSided ? 'ink_print_atlas_ds' : 'ink_print_atlas',
      color: [1, 1, 1, 1],
      doubleSided,
      alphaMode: 'OPAQUE',
      outTex: outPrintAtlasTex,
      clamp: true,
      xf: null,
      atlasPlacement: { atlas: printAtlas, outTex: outPrintAtlasTex, p: placement },
      bakeColor: true,
      whiteColor: true,
      dropUV0: false,
    }
  }

  if (cutout && srcTex) {
    if (alphaAtlas?.placements.has(srcTex)) {
      const placement = alphaAtlas.placements.get(srcTex)
      return {
        key: 'ink_alpha_atlas',
        name: 'ink_alpha_atlas',
        color: [1, 1, 1, 1],
        doubleSided: true,
        alphaMode: 'MASK',
        alphaCutoff: Math.max(srcMat.getAlphaCutoff(), 0.5),
        outTex: outAlphaAtlasTex,
        clamp: true,
        xf: null,
        atlasPlacement: { atlas: alphaAtlas, outTex: outAlphaAtlasTex, p: placement },
        bakeColor: true,
        whiteColor: true,
        dropUV0: false,
      }
    }
    const outTex = standaloneTexMap.get(srcTex)
    const srcXf = srcMat.getBaseColorTextureInfo()?.getExtension('KHR_texture_transform')
    const xf = srcXf ? { offset: srcXf.getOffset(), scale: srcXf.getScale(), rotation: srcXf.getRotation() } : null
    return {
      key: `ink_cutout|${srcTex.getName()}|${xf ? JSON.stringify(xf) : ''}`,
      name: name.startsWith('hd_mesh') ? 'hd_mesh' : `ink_cutout_${srcTex.getName()}`,
      color: [1, 1, 1, 1],
      doubleSided: true,
      alphaMode: 'MASK',
      alphaCutoff: Math.max(srcMat.getAlphaCutoff(), 0.5),
      outTex,
      clamp: false,
      xf,
      atlasPlacement: null,
      bakeColor: true,
      whiteColor: true,
      dropUV0: false,
    }
  }

  // Every opaque / solid / glossy / metallic surface collapses into ONE Ink bucket per sidedness,
  // with monochrome luminance baked into COLOR_0 and unused TEXCOORD_0 + NORMAL stripped!
  const key = doubleSided ? 'ink_solid_ds' : 'ink_solid'
  return {
    key,
    name: key,
    color: [1, 1, 1, 1],
    doubleSided,
    alphaMode: 'OPAQUE',
    outTex: null,
    atlasPlacement: null,
    bakeColor: true,
    inkTone: true,
    dropUV0: true,
  }
}

// ---------------------------------------------------------------------------
// Primitive transform + merge helpers (ZERO NORMAL attributes!)
// ---------------------------------------------------------------------------
function extractTransformedPrimitive(prim, relMat, spec) {
  const posAttr = prim.getAttribute('POSITION')
  const uv0Attr = prim.getAttribute('TEXCOORD_0')
  const uv1Attr = prim.getAttribute('TEXCOORD_1')
  const count = posAttr.getCount()

  const pos = new Float32Array(count * 3)
  const uv0 = uv0Attr && !spec.dropUV0 ? new Float32Array(count * 2) : null
  const uv1 = uv1Attr ? new Float32Array(count * 2) : null
  const col = spec.bakeColor ? new Float32Array(count * 3) : null

  const flip = mat3Det(relMat) < 0
  const v = [0, 0, 0]
  for (let i = 0; i < count; i++) {
    posAttr.getElement(i, v)
    pos[i * 3 + 0] = relMat[0] * v[0] + relMat[4] * v[1] + relMat[8] * v[2] + relMat[12]
    pos[i * 3 + 1] = relMat[1] * v[0] + relMat[5] * v[1] + relMat[9] * v[2] + relMat[13]
    pos[i * 3 + 2] = relMat[2] * v[0] + relMat[6] * v[1] + relMat[10] * v[2] + relMat[14]
  }

  if (uv0) {
    const t = [0, 0]
    const ap = spec.atlasPlacement
    const flipV = !!spec.flipV
    for (let i = 0; i < count; i++) {
      uv0Attr.getElement(i, t)
      const uRaw = t[0]
      const vRaw = flipV ? 1 - t[1] : t[1]
      if (ap) {
        const u = Math.min(1, Math.max(0, uRaw))
        const vv = Math.min(1, Math.max(0, vRaw))
        uv0[i * 2 + 0] = (ap.p.x + 0.5 + u * (ap.p.w - 1)) / ap.atlas.atlasW
        uv0[i * 2 + 1] = (ap.p.y + 0.5 + vv * (ap.p.h - 1)) / ap.atlas.atlasH
      } else {
        uv0[i * 2 + 0] = uRaw
        uv0[i * 2 + 1] = vRaw
      }
    }
  }

  if (uv1) {
    const t = [0, 0]
    for (let i = 0; i < count; i++) {
      uv1Attr.getElement(i, t)
      uv1[i * 2 + 0] = t[0]
      uv1[i * 2 + 1] = t[1]
    }
  }

  if (col) {
    const s = spec.whiteColor ? 1 : spec.inkTone ? inkLuminance(prim.getMaterial()) : 1
    for (let i = 0; i < count; i++) {
      col[i * 3 + 0] = s
      col[i * 3 + 1] = s
      col[i * 3 + 2] = s
    }
  }

  const idxAttr = prim.getIndices()
  let indices
  if (idxAttr) {
    const ic = idxAttr.getCount()
    indices = new Uint32Array(ic)
    for (let i = 0; i < ic; i++) indices[i] = idxAttr.getScalar(i)
  } else {
    indices = new Uint32Array(count)
    for (let i = 0; i < count; i++) indices[i] = i
  }
  if (flip) {
    for (let i = 0; i < indices.length; i += 3) {
      const tmp = indices[i + 1]
      indices[i + 1] = indices[i + 2]
      indices[i + 2] = tmp
    }
  }

  return { count, pos, uv0, uv1, col, indices }
}

function buildMergedMesh(name, chunks, outMat) {
  let totalVerts = 0
  let totalIndices = 0
  let hasUV0 = true
  let hasUV1 = true
  let hasCol = false
  for (const ch of chunks) {
    totalVerts += ch.count
    totalIndices += ch.indices.length
    if (!ch.uv0) hasUV0 = false
    if (!ch.uv1) hasUV1 = false
    if (ch.col) hasCol = true
  }

  const pos = new Float32Array(totalVerts * 3)
  const uv0 = hasUV0 ? new Float32Array(totalVerts * 2) : null
  const uv1 = hasUV1 ? new Float32Array(totalVerts * 2) : null
  const col = hasCol ? new Float32Array(totalVerts * 3) : null
  const indices = totalVerts > 65535 ? new Uint32Array(totalIndices) : new Uint16Array(totalIndices)

  let vOff = 0
  let iOff = 0
  for (const ch of chunks) {
    pos.set(ch.pos, vOff * 3)
    if (uv0) uv0.set(ch.uv0, vOff * 2)
    if (uv1) uv1.set(ch.uv1, vOff * 2)
    if (col) {
      if (ch.col) col.set(ch.col, vOff * 3)
      else col.fill(1, vOff * 3, (vOff + ch.count) * 3)
    }
    for (let i = 0; i < ch.indices.length; i++) {
      indices[iOff + i] = ch.indices[i] + vOff
    }
    vOff += ch.count
    iOff += ch.indices.length
  }

  const prim = outDoc.createPrimitive()
  prim.setAttribute('POSITION', outDoc.createAccessor().setType('VEC3').setArray(pos).setBuffer(outBuf))
  if (uv0) prim.setAttribute('TEXCOORD_0', outDoc.createAccessor().setType('VEC2').setArray(uv0).setBuffer(outBuf))
  if (uv1) prim.setAttribute('TEXCOORD_1', outDoc.createAccessor().setType('VEC2').setArray(uv1).setBuffer(outBuf))
  if (col) prim.setAttribute('COLOR_0', outDoc.createAccessor().setType('VEC3').setArray(col).setBuffer(outBuf))
  prim.setIndices(outDoc.createAccessor().setType('SCALAR').setArray(indices).setBuffer(outBuf))
  prim.setMaterial(outMat)

  return outDoc.createMesh(name).addPrimitive(prim)
}

// ---------------------------------------------------------------------------
// 2. Partition scene nodes into preserved scopes & unified Ink buckets
// ---------------------------------------------------------------------------
const GROUP_RE = /^(clk_|cup_)/
const INDIVIDUAL_RE = /^(nobake_|live_|emit_|anim_)/

const groupNodeMap = new Map()
function getOrCreateGroup(srcGroupNode) {
  const hit = groupNodeMap.get(srcGroupNode)
  if (hit) return hit
  const wMat = srcGroupNode.getWorldMatrix()
  const { translation, rotation, scale } = decomposeMat4(wMat)
  const outNode = outDoc
    .createNode(srcGroupNode.getName())
    .setTranslation(translation)
    .setRotation(rotation)
    .setScale(scale)
  outScene.addChild(outNode)
  const entry = { outNode, invWorld: mat4Invert(wMat), buckets: new Map() }
  groupNodeMap.set(srcGroupNode, entry)
  return entry
}

const staticKeepBuckets = new Map()
const staticCutawayBuckets = new Map()

function pushToBucket(bucketMap, spec, chunk) {
  let b = bucketMap.get(spec.key)
  if (!b) {
    b = { spec, chunks: [] }
    bucketMap.set(spec.key, b)
  }
  b.chunks.push(chunk)
}

function attachIndividualMeshNode(srcNode, parentOutNode, parentInvWorld, isCutawayAnim) {
  const srcName = srcNode.getName()
  const isAnim = srcName.startsWith('anim_') || srcNode.getParentNode()?.getName().startsWith('anim_')
  const srcMesh = srcNode.getMesh()
  const srcParent = srcNode.getParentNode()

  if (srcParent && srcParent.getName().startsWith('anim_')) {
    const animSrc = srcParent
    const animParentWorld = animSrc.getParentNode()?.getWorldMatrix() ?? mat4Identity()
    const relParent = mat4Mul(parentInvWorld, animParentWorld)
    const pTrs = decomposeMat4(relParent)
    const pivotWrap = outDoc
      .createNode(`${isCutawayAnim ? 'cutaway_' : ''}wrap_${animSrc.getName()}`)
      .setTranslation(pTrs.translation)
      .setRotation(pTrs.rotation)
      .setScale(pTrs.scale)
    parentOutNode.addChild(pivotWrap)

    const animOut = outDoc
      .createNode(animSrc.getName())
      .setTranslation(animSrc.getTranslation())
      .setRotation(animSrc.getRotation())
      .setScale(animSrc.getScale())
    pivotWrap.addChild(animOut)

    const childOut = outDoc
      .createNode(srcName)
      .setTranslation(srcNode.getTranslation())
      .setRotation(srcNode.getRotation())
      .setScale(srcNode.getScale())
    const prim = srcMesh.listPrimitives()[0]
    const spec = makeMaterialSpec(prim.getMaterial())
    const chunk = extractTransformedPrimitive(prim, mat4Identity(), spec)
    childOut.setMesh(buildMergedMesh(srcName, [chunk], getOrCreateOutMaterial(spec)))
    animOut.addChild(childOut)
    return
  }

  if (isAnim) {
    const parentWorld = srcParent?.getWorldMatrix() ?? mat4Identity()
    const relParent = mat4Mul(parentInvWorld, parentWorld)
    const pTrs = decomposeMat4(relParent)
    const pivotWrap = outDoc
      .createNode(`${isCutawayAnim ? 'cutaway_' : ''}wrap_${srcName}`)
      .setTranslation(pTrs.translation)
      .setRotation(pTrs.rotation)
      .setScale(pTrs.scale)
    parentOutNode.addChild(pivotWrap)

    const animOut = outDoc
      .createNode(srcName)
      .setTranslation(srcNode.getTranslation())
      .setRotation(srcNode.getRotation())
      .setScale(srcNode.getScale())
    const prim = srcMesh.listPrimitives()[0]
    const spec = makeMaterialSpec(prim.getMaterial())
    const chunk = extractTransformedPrimitive(prim, mat4Identity(), spec)
    animOut.setMesh(buildMergedMesh(srcName, [chunk], getOrCreateOutMaterial(spec)))
    pivotWrap.addChild(animOut)
    return
  }

  const relMat = mat4Mul(parentInvWorld, srcNode.getWorldMatrix())
  const trs = decomposeMat4(relMat)
  const outNode = outDoc
    .createNode(srcName)
    .setTranslation(trs.translation)
    .setRotation(trs.rotation)
    .setScale(trs.scale)

  const prim = srcMesh.listPrimitives()[0]
  let spec
  if (srcName === 'live_cork' && outCorkTex) {
    spec = {
      key: 'live_cork',
      name: 'live_cork',
      color: [1, 1, 1, 1],
      doubleSided: false,
      alphaMode: 'OPAQUE',
      outTex: outCorkTex,
      clamp: true,
      xf: null,
      atlasPlacement: null,
      bakeColor: true,
      whiteColor: true,
      flipV: true,
      dropUV0: false,
    }
  } else if (srcName === 'nobake_screen_monitor' && outMonitorTex) {
    spec = {
      key: 'nobake_screen_monitor',
      name: 'nobake_screen_monitor',
      color: [1, 1, 1, 1],
      doubleSided: false,
      alphaMode: 'OPAQUE',
      outTex: outMonitorTex,
      clamp: true,
      xf: null,
      atlasPlacement: null,
      bakeColor: false,
      flipV: true,
      dropUV0: false,
    }
  } else if (srcName === 'nobake_screen_laptop' && outLaptopTex) {
    spec = {
      key: 'nobake_screen_laptop',
      name: 'nobake_screen_laptop',
      color: [1, 1, 1, 1],
      doubleSided: false,
      alphaMode: 'OPAQUE',
      outTex: outLaptopTex,
      clamp: true,
      xf: null,
      atlasPlacement: null,
      bakeColor: false,
      flipV: true,
      dropUV0: false,
    }
  } else if (srcName === 'nobake_outside' || srcName.startsWith('nobake_screen_') || srcName.startsWith('live_')) {
    const isLive = srcName.startsWith('live_')
    spec = {
      key: isLive ? 'placeholder_live' : 'placeholder_nobake',
      name: isLive ? 'placeholder_live' : 'placeholder_nobake',
      color: [1, 1, 1, 1],
      doubleSided: false,
      alphaMode: 'OPAQUE',
      outTex: null,
      atlasPlacement: null,
      bakeColor: isLive,
      whiteColor: isLive,
      dropUV0: false,
    }
  } else {
    spec = makeMaterialSpec(prim.getMaterial())
  }
  const chunk = extractTransformedPrimitive(prim, mat4Identity(), spec)
  outNode.setMesh(buildMergedMesh(srcName, [chunk], getOrCreateOutMaterial(spec)))
  parentOutNode.addChild(outNode)
}

const hasGuitarPatch = !CLI_IN && fs.existsSync(GUITAR_PATCH_GLB)
let retiredCount = 0
srcScene.traverse((node) => {
  const mesh = node.getMesh()
  if (!mesh) return
  const anc = getAncestors(node)
  const ancNames = anc.map((n) => n.getName())
  if (hasGuitarPatch && ancNames.includes('clk_guitar')) return

  const b = getWorldBounds(node)
  const alongX = b.dims[0] > 5 && b.dims[2] < 0.08 && b.min[2] > 2.9
  const alongZ = b.dims[2] > 5 && b.dims[0] < 0.08 && b.min[0] > 2.9
  const inBed = ancNames.includes('model_bed')
  const againstFrontWall = (b.min[2] + b.max[2]) / 2 > 2.35 && !inBed
  const onRightWall = b.min[0] > 2.6
  const cy = (b.min[1] + b.max[1]) / 2
  const cz = (b.min[2] + b.max[2]) / 2
  const isRetired =
    (onRightWall && cz > -1.65 && cz < -0.3 && cy > 1.4 && cy < 3.0) ||
    ancNames.includes('clk_baybayin') ||
    ancNames.includes('emit_ceiling')
  if (isRetired) {
    retiredCount++
    return
  }
  const isCutaway = alongX || alongZ || againstFrontWall || onRightWall

  const groupNode = anc.find((n) => GROUP_RE.test(n.getName())) ?? null
  const isIndividual =
    INDIVIDUAL_RE.test(node.getName()) ||
    (node.getParentNode() && INDIVIDUAL_RE.test(node.getParentNode().getName()))

  const posterMatch = /^live_poster_(\d+)$/.exec(node.getName())
  if (posterMatch && livePosterSpec && posterAtlas && groupNode) {
    const idx = Number(posterMatch[1])
    const placement = posterAtlas.placements.get(idx)
    if (placement) {
      const g = getOrCreateGroup(groupNode)
      const relMat = mat4Mul(g.invWorld, node.getWorldMatrix())
      const tileSpec = {
        ...livePosterSpec,
        atlasPlacement: { atlas: posterAtlas, outTex: outPosterAtlasTex, p: placement },
        whiteColor: true,
        flipV: true,
      }
      for (const prim of mesh.listPrimitives()) {
        const chunk = extractTransformedPrimitive(prim, relMat, tileSpec)
        pushToBucket(g.buckets, livePosterSpec, chunk)
      }
      return
    }
  }

  if (isIndividual) {
    if (groupNode) {
      const g = getOrCreateGroup(groupNode)
      attachIndividualMeshNode(node, g.outNode, g.invWorld, isCutaway)
    } else {
      attachIndividualMeshNode(node, outScene, mat4Identity(), isCutaway)
    }
    return
  }

  if (groupNode) {
    const g = getOrCreateGroup(groupNode)
    const relMat = mat4Mul(g.invWorld, node.getWorldMatrix())
    for (const prim of mesh.listPrimitives()) {
      const spec = makeMaterialSpec(prim.getMaterial())
      const chunk = extractTransformedPrimitive(prim, relMat, spec)
      pushToBucket(g.buckets, spec, chunk)
    }
    return
  }

  const wMat = node.getWorldMatrix()
  const targetMap = isCutaway ? staticCutawayBuckets : staticKeepBuckets
  for (const prim of mesh.listPrimitives()) {
    const spec = makeMaterialSpec(prim.getMaterial())
    const chunk = extractTransformedPrimitive(prim, wMat, spec)
    pushToBucket(targetMap, spec, chunk)
  }
})

for (const [srcGroup, g] of groupNodeMap.entries()) {
  let idx = 0
  for (const { spec, chunks } of g.buckets.values()) {
    const meshName = spec.key === 'live_posters' ? 'live_posters' : `${srcGroup.getName()}_m${idx++}`
    const m = buildMergedMesh(meshName, chunks, getOrCreateOutMaterial(spec))
    g.outNode.addChild(outDoc.createNode(meshName).setMesh(m))
  }
}

// Splice in targeted dreadnought guitar patch (with dedicated lightmap_guitar_*.webp UVs)
if (hasGuitarPatch) {
  const patchDoc = await io.read(GUITAR_PATCH_GLB)
  await patchDoc.transform(dequantize())
  const patchScene = patchDoc.getRoot().listScenes()[0]
  let clkSrc = null
  patchScene.traverse((n) => {
    if (n.getName() === 'clk_guitar') clkSrc = n
  })
  if (clkSrc) {
    const wMat = clkSrc.getWorldMatrix()
    const invWorld = mat4Invert(wMat)
    const { translation, rotation, scale } = decomposeMat4(wMat)
    const outClk = outDoc
      .createNode('clk_guitar')
      .setTranslation(translation)
      .setRotation(rotation)
      .setScale(scale)
    outScene.addChild(outClk)
    const patchSpec = {
      key: 'ink_guitar_patched',
      name: 'ink_guitar_patched',
      color: [1, 1, 1, 1],
      doubleSided: true,
      alphaMode: 'OPAQUE',
      outTex: null,
      atlasPlacement: null,
      bakeColor: true,
      inkTone: true,
      dropUV0: true,
    }
    const chunks = []
    clkSrc.traverse((n) => {
      const m = n.getMesh()
      if (!m) return
      const relMat = mat4Mul(invWorld, n.getWorldMatrix())
      for (const prim of m.listPrimitives()) {
        chunks.push(extractTransformedPrimitive(prim, relMat, patchSpec))
      }
    })
    if (chunks.length) {
      const merged = buildMergedMesh('clk_guitar_m0', chunks, getOrCreateOutMaterial(patchSpec))
      outClk.addChild(outDoc.createNode('clk_guitar_m0').setMesh(merged))
    }
  }
}

let sIdx = 0
for (const { spec, chunks } of staticKeepBuckets.values()) {
  const meshName = `static_${spec.name}_${sIdx++}`
  const m = buildMergedMesh(meshName, chunks, getOrCreateOutMaterial(spec))
  outScene.addChild(outDoc.createNode(meshName).setMesh(m))
}

let cIdx = 0
for (const { spec, chunks } of staticCutawayBuckets.values()) {
  const meshName = `cutaway_${spec.name}_${cIdx++}`
  const m = buildMergedMesh(meshName, chunks, getOrCreateOutMaterial(spec))
  outScene.addChild(outDoc.createNode(meshName).setMesh(m))
}

// 3. Dedup, prune, 16-bit UV quantization, and Meshopt compression
await outDoc.transform(
  dedup(),
  prune({ keepAttributes: true }),
  quantize({
    quantizePosition: 14,
    quantizeTexcoord: 16,
    quantizeColor: 8,
  }),
  meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
)

const meshoptExt = outDoc.getRoot().listExtensionsUsed().find((e) => e.extensionName === EXTMeshoptCompression.EXTENSION_NAME)
if (meshoptExt) meshoptExt.setRequired(true)

const outBytes = await io.writeBinary(outDoc)
fs.writeFileSync(OUT_PATH, outBytes)

const outRoot = outDoc.getRoot()
const newStats = {
  nodes: outRoot.listNodes().length,
  meshes: outRoot.listMeshes().length,
  materials: outRoot.listMaterials().length,
  textures: outRoot.listTextures().length,
  bytes: outBytes.byteLength,
  retiredRemoved: retiredCount,
}

console.log('=== INK-ONLY GLB OPTIMIZATION SUMMARY ===')
console.log('Before:', origStats)
console.log('After: ', newStats)
console.log(
  `Size: ${(origStats.bytes / 1024 / 1024).toFixed(2)} MB -> ${(newStats.bytes / 1024 / 1024).toFixed(2)} MB (${(
    (1 - newStats.bytes / origStats.bytes) *
    100
  ).toFixed(1)}% smaller)`,
)
console.log(`Meshes: ${origStats.meshes} -> ${newStats.meshes} (${(origStats.meshes / newStats.meshes).toFixed(1)}x fewer)`)
console.log(`Materials: ${origStats.materials} -> ${newStats.materials} (${(origStats.materials / newStats.materials).toFixed(1)}x fewer)`)
console.log(`Textures: ${origStats.textures} -> ${newStats.textures} (${(origStats.textures / newStats.textures).toFixed(1)}x fewer)`)
