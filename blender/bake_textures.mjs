/**
 * Pre-bakes runtime/procedural textures from site/src into static assets:
 *   - blender/baked_textures/corkboard.png       (live_cork, with Caveat + Inter fonts)
 *   - blender/baked_textures/screen_monitor.png  (nobake_screen_monitor, with JetBrains Mono)
 *   - blender/baked_textures/screen_laptop.png   (nobake_screen_laptop, with JetBrains Mono)
 *   - blender/baked_textures/poster_{0..3}.png   (official TMDB posters, fallback to typographic canvas)
 *   - site/public/room/outside_{day,day_rain,night,night_rain}.webp (4 window backdrops)
 *
 * Uses Vite + headless Edge/Chrome via CDP (zero extra npm dependencies) so the exact same
 * site/src/data/content.ts + liveTextures.ts + textures.ts code remains the single source of truth.
 *
 * Usage:
 *   node bake_textures.mjs
 */
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import sharp from 'sharp'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const SITE_DIR = path.join(ROOT, 'site')
const OUT_RAW_DIR = path.join(__dirname, 'baked_textures')
const LIGHTMAPS_RAW_DIR = path.join(__dirname, 'lightmaps_raw')
const OUT_ROOM_DIR = path.join(SITE_DIR, 'public', 'room')

const BAKE_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600;700;800&family=Noto+Sans+Tagalog&family=Rubik+Mono+One&family=Caveat:wght@500;600&display=swap" rel="stylesheet" />
</head>
<body>
<script type="module">
  import { corkboard, credentials, letterboxd, papers, profile } from '/src/data/content.ts'
  import { pub } from '/src/data/publish.ts'
  import { liveCorkboard, onLiveTextureChange } from '/src/room/liveTextures.ts'
  import { certificateTexture, codeEditorTexture, monitorTexture, outsideTexture, posterTexture } from '/src/room/textures.ts'

  window.__BAKE_PROMISE__ = (async () => {
    const fontsToLoad = [
      ['600 42px Caveat'],
      ['600 38px Caveat'],
      ['400 58px "Rubik Mono One"'],
      ['400 44px "Rubik Mono One"'],
      ['400 20px "Noto Sans Tagalog"', 'ᜃ᜔ᜏᜇ᜔ᜆᜓ'],
      ['500 21px "JetBrains Mono"'],
      ['700 28px "JetBrains Mono"'],
      ['800 28px "JetBrains Mono"'],
      ['700 14px "JetBrains Mono"'],
      ['600 17px "JetBrains Mono"'],
      ['500 19px "JetBrains Mono"'],
      ['800 22px Inter'],
      ['800 64px Inter'],
      ['600 18px Inter'],
      ['500 16px Inter'],
    ]
    await Promise.allSettled(fontsToLoad.map(([f, sample]) => (sample ? document.fonts.load(f, sample) : document.fonts.load(f))))
    await document.fonts.ready

    // Build corkboard and wait if any local corkboard photos are configured
    const corkTex = liveCorkboard()
    const expectedPhotos = corkboard.photos.filter((p) => p.src).length
    if (expectedPhotos > 0) {
      await new Promise((resolve) => {
        let seen = 0
        const timer = setTimeout(resolve, 4000)
        const unsub = onLiveTextureChange(() => {
          seen++
          if (seen >= expectedPhotos) {
            clearTimeout(timer)
            unsub()
            resolve()
          }
        })
      })
    }
    // Give one frame for any pending font redraw callback
    await new Promise((r) => setTimeout(r, 150))

    const monTex = monitorTexture()
    const lapTex = codeEditorTexture()
    const paper = papers[0]
    const aws = credentials.find((c) => /AWS Certified/i.test(c.title))
    const cert0Tex = certificateTexture('IEEE TENCON 2026 · Published paper', paper.title, [paper.authors, pub(paper.venue)])
    const cert1Tex = certificateTexture(
      (aws?.issuer ?? 'Amazon Web Services') + ' · Certification',
      aws?.title ?? 'AWS Certified Cloud Practitioner',
      ['Awarded to ' + profile.name, [aws?.date && ('Issued ' + aws.date), aws?.detail].filter(Boolean).join(' · ')],
      '#1f4e79',
    )
    await new Promise((r) => setTimeout(r, 100))

    const toPng = (tex) => tex.image.toDataURL('image/png')

    const posterFallbacks = letterboxd.favorites.map((f, i) => ({
      title: f.title,
      url: f.posterUrl,
      fallbackPng: toPng(posterTexture(f.title, f.year, f.poster.top, f.poster.bottom, f.poster.accent, i + 1)),
    }))

    return {
      fontsLoaded: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family),
      corkboard: toPng(corkTex),
      screen_monitor: toPng(monTex),
      screen_laptop: toPng(lapTex),
      cert_0: toPng(cert0Tex),
      cert_1: toPng(cert1Tex),
      outside_day: toPng(outsideTexture(false, false)),
      outside_day_rain: toPng(outsideTexture(false, true)),
      outside_night: toPng(outsideTexture(true, false)),
      outside_night_rain: toPng(outsideTexture(true, true)),
      posters: posterFallbacks,
    }
  })()
</script>
</body>
</html>`

function findBrowser() {
  if (process.env.CHROME && fs.existsSync(process.env.CHROME)) return process.env.CHROME
  const candidates =
    process.platform === 'win32'
      ? [
          'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
          'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
          'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
          'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
        ]
      : process.platform === 'darwin'
        ? [
            '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
            '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
            '/Applications/Chromium.app/Contents/MacOS/Chromium',
          ]
        : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge']
  for (const c of candidates) {
    if (fs.existsSync(c)) return c
  }
  throw new Error('No Chromium/Chrome/Edge browser found. Set CHROME=/path/to/browser.')
}

function launchBrowser(browserBin, userDataDir) {
  return new Promise((resolve, reject) => {
    const proc = spawn(
      browserBin,
      [
        '--headless=new',
        '--disable-gpu',
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-extensions',
        '--remote-debugging-port=0',
        `--user-data-dir=${userDataDir}`,
        'about:blank',
      ],
      { stdio: ['ignore', 'pipe', 'pipe'] },
    )
    let stderr = ''
    const timer = setTimeout(() => {
      proc.kill()
      reject(new Error(`Timed out waiting for browser DevTools port.\n${stderr}`))
    }, 15000)

    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString()
      const m = /DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//.exec(stderr)
      if (m) {
        clearTimeout(timer)
        resolve({ proc, port: Number(m[1]) })
      }
    })
    proc.on('error', (err) => {
      clearTimeout(timer)
      reject(err)
    })
    proc.on('exit', (code) => {
      clearTimeout(timer)
      reject(new Error(`Browser exited early (code ${code}).\n${stderr}`))
    })
  })
}

async function createCdpClient(port) {
  const res = await fetch(`http://127.0.0.1:${port}/json/list`)
  const targets = await res.json()
  const page = targets.find((t) => t.type === 'page') ?? targets[0]
  if (!page?.webSocketDebuggerUrl) throw new Error('No DevTools page target found')

  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true })
    ws.addEventListener('error', reject, { once: true })
  })

  let nextId = 1
  const pending = new Map()
  const eventWaiters = new Map()

  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(String(ev.data))
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id)
      pending.delete(msg.id)
      if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)))
      else resolve(msg.result)
    } else if (msg.method && eventWaiters.has(msg.method)) {
      const list = eventWaiters.get(msg.method)
      eventWaiters.delete(msg.method)
      for (const fn of list) fn(msg.params)
    }
  })

  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = nextId++
      pending.set(id, { resolve, reject })
      ws.send(JSON.stringify({ id, method, params }))
    })

  const once = (method) =>
    new Promise((resolve) => {
      const list = eventWaiters.get(method) ?? []
      list.push(resolve)
      eventWaiters.set(method, list)
    })

  return { send, once, close: () => ws.close() }
}

function decodeDataUrl(dataUrl) {
  const idx = dataUrl.indexOf(',')
  return Buffer.from(dataUrl.slice(idx + 1), 'base64')
}

async function main() {
  fs.mkdirSync(OUT_RAW_DIR, { recursive: true })
  fs.mkdirSync(OUT_ROOM_DIR, { recursive: true })

  // Load Vite from site/node_modules so blender/ stays lightweight
  const viteModUrl = pathToFileURL(path.join(SITE_DIR, 'node_modules', 'vite', 'dist', 'node', 'index.js')).href
  const { createServer } = await import(viteModUrl)

  const server = await createServer({
    root: SITE_DIR,
    configFile: path.join(SITE_DIR, 'vite.config.ts'),
    logLevel: 'silent',
    server: { host: '127.0.0.1', port: 0, strictPort: false },
    plugins: [
      {
        name: 'bake-textures-page',
        configureServer(srv) {
          srv.middlewares.use('/__bake_textures.html', (_req, res) => {
            res.setHeader('Content-Type', 'text/html; charset=utf-8')
            res.end(BAKE_HTML)
          })
        },
      },
    ],
  })

  await server.listen()
  const address = server.httpServer.address()
  const url = `http://127.0.0.1:${address.port}/__bake_textures.html`

  const browserBin = findBrowser()
  const tmpProfile = fs.mkdtempSync(path.join(os.tmpdir(), 'kwarto-bake-'))
  let browserProc = null
  let cdp = null

  try {
    console.log(`[bake-textures] Rendering canvases via ${path.basename(browserBin)} at ${url}`)
    const launched = await launchBrowser(browserBin, tmpProfile)
    browserProc = launched.proc
    cdp = await createCdpClient(launched.port)

    await cdp.send('Page.enable')
    const loaded = cdp.once('Page.loadEventFired')
    await cdp.send('Page.navigate', { url })
    await loaded

    const evalRes = await cdp.send('Runtime.evaluate', {
      expression: 'window.__BAKE_PROMISE__',
      awaitPromise: true,
      returnByValue: true,
    })
    if (evalRes.exceptionDetails) {
      throw new Error(`Page evaluation error: ${JSON.stringify(evalRes.exceptionDetails)}`)
    }
    const data = evalRes.result.value
    const uniqueFonts = [...new Set(data.fontsLoaded)]
    console.log(`[bake-textures] Loaded fonts: ${uniqueFonts.join(', ') || '(system fallback)'}`)

    // 1. Write lossless PNG intermediates for GLB embedding (corkboard + screens + wall certificates)
    for (const key of ['corkboard', 'screen_monitor', 'screen_laptop', 'cert_0', 'cert_1']) {
      const buf = decodeDataUrl(data[key])
      const outPath = path.join(OUT_RAW_DIR, `${key}.png`)
      fs.writeFileSync(outPath, buf)
      const meta = await sharp(buf).metadata()
      console.log(`[bake-textures] Saved ${path.relative(ROOT, outPath)} (${meta.width}x${meta.height}, ${(buf.length / 1024).toFixed(1)} KB PNG)`)
    }

    // 2. Fetch official TMDB posters (fallback to rendered typographic canvas if offline)
    for (let i = 0; i < data.posters.length; i++) {
      const { title, url: posterUrl, fallbackPng } = data.posters[i]
      let srcBuf = null
      let sourceLabel = 'TMDB'
      try {
        const res = await fetch(posterUrl, { signal: AbortSignal.timeout(12000) })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        srcBuf = Buffer.from(await res.arrayBuffer())
      } catch (err) {
        console.warn(`[bake-textures] Failed to fetch TMDB poster "${title}" (${err.message}); using typographic fallback`)
        srcBuf = decodeDataUrl(fallbackPng)
        sourceLabel = 'fallback'
      }
      const resized = await sharp(srcBuf)
        .resize(256, 384, { fit: 'cover', position: 'centre', kernel: sharp.kernel.lanczos3 })
        .png()
        .toBuffer()
      const outPath = path.join(OUT_RAW_DIR, `poster_${i}.png`)
      fs.writeFileSync(outPath, resized)
      console.log(`[bake-textures] Saved ${path.relative(ROOT, outPath)} (256x384, ${sourceLabel}: ${title})`)
    }

    // 3. Encode the 4 outside window backdrops as grayscale WebP in site/public/room/ (Ink-only room)
    let outsideTotal = 0
    for (const key of ['outside_day', 'outside_day_rain', 'outside_night', 'outside_night_rain']) {
      const pngBuf = decodeDataUrl(data[key])
      const webpBuf = await sharp(pngBuf).modulate({ saturation: 0 }).webp({ quality: 82, effort: 5 }).toBuffer()
      const outPath = path.join(OUT_ROOM_DIR, `${key}.webp`)
      fs.writeFileSync(outPath, webpBuf)
      outsideTotal += webpBuf.length
      console.log(`[bake-textures] Saved ${path.relative(ROOT, outPath)} (${(webpBuf.length / 1024).toFixed(1)} KB grayscale WebP)`)
    }
    console.log(`[bake-textures] Outside backdrops total: ${(outsideTotal / 1024).toFixed(1)} KB`)

    // 4. Convert lightmaps to grayscale WebP from blender/lightmaps_raw/ (InkEffect uses luminance only)
    fs.mkdirSync(LIGHTMAPS_RAW_DIR, { recursive: true })
    let lmBefore = 0
    let lmAfter = 0
    for (const name of ['lightmap_day.webp', 'lightmap_night.webp', 'lightmap_cozy.webp']) {
      const rawPath = path.join(LIGHTMAPS_RAW_DIR, name)
      const pubPath = path.join(OUT_ROOM_DIR, name)
      if (!fs.existsSync(rawPath) && fs.existsSync(pubPath)) {
        fs.copyFileSync(pubPath, rawPath)
      }
      if (!fs.existsSync(rawPath)) continue
      const rawBuf = fs.readFileSync(rawPath)
      lmBefore += rawBuf.length
      const grayBuf = await sharp(rawBuf).modulate({ saturation: 0 }).webp({ quality: 82, effort: 5 }).toBuffer()
      fs.writeFileSync(pubPath, grayBuf)
      lmAfter += grayBuf.length
      console.log(
        `[bake-textures] Grayscaled ${name}: ${(rawBuf.length / 1024).toFixed(1)} KB -> ${(grayBuf.length / 1024).toFixed(1)} KB`,
      )
    }
    if (lmBefore > 0) {
      console.log(
        `[bake-textures] Lightmaps total: ${(lmBefore / 1024).toFixed(1)} KB -> ${(lmAfter / 1024).toFixed(1)} KB (${(
          (1 - lmAfter / lmBefore) *
          100
        ).toFixed(1)}% smaller)`,
      )
    }
  } finally {
    try {
      await cdp?.send('Browser.close').catch(() => {})
      cdp?.close()
    } catch {}
    if (browserProc && browserProc.exitCode === null) {
      browserProc.kill()
      await new Promise((r) => {
        browserProc.once('exit', r)
        setTimeout(r, 1500)
      })
    }
    await server.close()
    try {
      fs.rmSync(tmpProfile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
    } catch {}
  }
}

main().catch((err) => {
  console.error('[bake-textures] Error:', err)
  process.exit(1)
})
