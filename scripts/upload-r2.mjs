import { readdir } from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const DIST_DIR = path.resolve(ROOT, process.env.DIST_DIR || "site/dist");
const CONCURRENCY = 4;

const CONTENT_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".pdf": "application/pdf",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

async function walk(dir, base = dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walk(full, base)));
    } else if (entry.isFile()) {
      const key = path.relative(base, full).split(path.sep).join("/");
      files.push({ full, key });
    }
  }
  return files;
}

async function uploadOne(bucket, { full, key }) {
  const ext = path.extname(key).toLowerCase();
  const contentType = CONTENT_TYPES[ext] || "application/octet-stream";
  const wranglerBin = process.env.WRANGLER_BIN || (process.platform === "win32" ? "wrangler.cmd" : "wrangler");
  console.log(`Uploading ${key} -> r2://${bucket}/${key} (${contentType})`);
  await execFileAsync(
    wranglerBin,
    [
      "r2",
      "object",
      "put",
      `${bucket}/${key}`,
      "--file",
      full,
      "--content-type",
      contentType,
      "--remote",
    ],
    { cwd: ROOT, maxBuffer: 10 * 1024 * 1024 }
  );
}

async function main() {
  const bucket = process.env.R2_BUCKET_NAME;
  if (!bucket) {
    throw new Error("R2_BUCKET_NAME environment variable is required.");
  }

  const files = await walk(DIST_DIR);
  if (files.length === 0) {
    throw new Error(`No files found in ${DIST_DIR}. Build site/ first.`);
  }

  let index = 0;
  async function workerLoop() {
    while (index < files.length) {
      const current = files[index++];
      await uploadOne(bucket, current);
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, files.length) }, workerLoop));
  console.log(`Uploaded ${files.length} files from ${DIST_DIR} to R2 bucket "${bucket}".`);
}

main().catch((err) => {
  console.error(err.stderr || err.message || err);
  process.exit(1);
});
