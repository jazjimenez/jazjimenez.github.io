/**
 * Cross-platform Blender runner for Windows, macOS, and Linux.
 * Automatically locates Blender (BLENDER env var, PATH, or default install folders).
 *
 * Usage:
 *   node run_blender.mjs fetch-assets
 *   node run_blender.mjs bake-preview
 *   node run_blender.mjs bake-full
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

function findBlender() {
  if (process.env.BLENDER && fs.existsSync(process.env.BLENDER)) return process.env.BLENDER

  if (process.platform === 'win32') {
    const base = 'C:\\Program Files\\Blender Foundation'
    if (fs.existsSync(base)) {
      const dirs = fs
        .readdirSync(base, { withFileTypes: true })
        .filter((d) => d.isDirectory() && d.name.startsWith('Blender'))
        .map((d) => d.name)
        .sort()
        .reverse()
      for (const d of dirs) {
        const exe = path.join(base, d, 'blender.exe')
        if (fs.existsSync(exe)) return exe
      }
    }
  } else if (process.platform === 'darwin') {
    const mac = '/Applications/Blender.app/Contents/MacOS/Blender'
    if (fs.existsSync(mac)) return mac
  }

  const probe = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['blender'], { encoding: 'utf8' })
  if (probe.status === 0) {
    const hit = probe.stdout.trim().split(/\r?\n/)[0]
    if (hit && fs.existsSync(hit)) return hit
  }

  throw new Error('Blender not found. Install it (`winget install BlenderFoundation.Blender` on Windows) or set BLENDER=/path/to/blender.')
}

function findBlenderPython(blenderBin) {
  const dir = path.dirname(blenderBin)
  // Windows: C:\Program Files\Blender Foundation\Blender X.Y\X.Y\python\bin\python.exe
  // macOS:   .../MacOS/../Resources/X.Y/python/bin/python3.11
  const roots = [dir, path.resolve(dir, '../Resources')]
  for (const r of roots) {
    if (!fs.existsSync(r)) continue
    for (const entry of fs.readdirSync(r, { withFileTypes: true })) {
      if (!entry.isDirectory() || !/^\d+\.\d+/.test(entry.name)) continue
      const pyDir = path.join(r, entry.name, 'python', 'bin')
      if (!fs.existsSync(pyDir)) continue
      for (const f of fs.readdirSync(pyDir)) {
        if (/^python(\d+(\.\d+)?)?(\.exe)?$/i.test(f)) return path.join(pyDir, f)
      }
    }
  }
  return null
}

function run(cmd, args) {
  console.log('[run_blender]', cmd, args.join(' '))
  const res = spawnSync(cmd, args, { stdio: 'inherit', cwd: __dirname })
  if (res.error) throw res.error
  if (res.status !== 0) process.exit(res.status ?? 1)
}

const task = process.argv[2]
const extra = process.argv.slice(3)
const blender = findBlender()

if (task === 'fetch-assets') {
  const py = findBlenderPython(blender)
  if (!py) throw new Error(`Could not locate bundled Python next to ${blender}`)
  run(py, [path.join(__dirname, 'fetch_assets.py')])
} else if (task === 'bake-preview') {
  const outDir = path.join(__dirname, 'preview_bake')
  run(blender, ['-b', '--factory-startup', '--python', path.join(__dirname, 'bake_room.py'), '--', '--size', '1024', '--samples', '48', '--out', outDir, ...extra])
} else if (task === 'bake-full') {
  run(blender, ['-b', '--factory-startup', '--python', path.join(__dirname, 'bake_room.py'), '--', '--size', '4096', '--samples', '320', ...extra])
} else {
  console.error('Usage: node run_blender.mjs <fetch-assets|bake-preview|bake-full> [extra args]')
  process.exit(1)
}
