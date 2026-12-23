import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";

function createMockEnv(initialFiles = {}, initialCount = 0) {
  let count = initialCount;
  const files = new Map(Object.entries(initialFiles));

  return {
    SITE_BUCKET: {
      async head(key) {
        const entry = files.get(key);
        if (!entry) return null;
        return {
          httpEtag: entry.etag || `"etag-${key}"`,
          httpMetadata: entry.contentType ? { contentType: entry.contentType } : {},
        };
      },
      async get(key) {
        const entry = files.get(key);
        if (!entry) return null;
        return {
          body: entry.body,
          httpEtag: entry.etag || `"etag-${key}"`,
          httpMetadata: entry.contentType ? { contentType: entry.contentType } : {},
        };
      },
    },
    VISITS_DB: {
      prepare(sql) {
        return {
          bind() {
            return {
              async first() {
                if (sql.includes("ON CONFLICT")) {
                  count += 1;
                  return { count };
                }
                return { count };
              },
            };
          },
        };
      },
    },
  };
}

const mockCtx = { waitUntil() {} };

test("GET /api/health returns ok", async () => {
  const env = createMockEnv();
  const res = await worker.fetch(new Request("https://portfolio.workers.dev/api/health"), env, mockCtx);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.status, "ok");
});

test("GET and POST /api/visits read and atomically increment counter", async () => {
  const env = createMockEnv({}, 41);

  const read1 = await worker.fetch(new Request("https://portfolio.workers.dev/api/visits"), env, mockCtx);
  assert.equal(read1.status, 200);
  assert.equal((await read1.json()).count, 41);
  assert.equal(read1.headers.get("Cache-Control"), "no-store");

  const inc = await worker.fetch(
    new Request("https://portfolio.workers.dev/api/visits", { method: "POST" }),
    env,
    mockCtx
  );
  assert.equal(inc.status, 200);
  assert.equal((await inc.json()).count, 42);
});

test("GET /api/edge reports PoP, D1 timing, and R2 status", async () => {
  const env = createMockEnv({ "index.html": { body: "<!doctype html>" } }, 9);
  const req = new Request("https://portfolio.workers.dev/api/edge");
  Object.defineProperty(req, "cf", {
    value: { colo: "MNL", city: "Manila", country: "PH", httpProtocol: "HTTP/2", tlsVersion: "TLSv1.3" },
  });

  const res = await worker.fetch(req, env, mockCtx);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.colo, "MNL");
  assert.equal(body.city, "Manila");
  assert.equal(body.country, "PH");
  assert.equal(body.visits, 9);
  assert.equal(body.r2Ready, true);
  assert.equal(typeof body.d1Ms, "number");
  assert.equal(typeof body.r2Ms, "number");
});

test("GET /api/badge.svg renders SVG containing visit count", async () => {
  const env = createMockEnv({}, 128);
  const res = await worker.fetch(new Request("https://portfolio.workers.dev/api/badge.svg"), env, mockCtx);
  assert.equal(res.status, 200);
  assert.match(res.headers.get("Content-Type"), /image\/svg\+xml/);
  assert.match(await res.text(), /128/);
});

test("Static R2 assets return proper MIME types, immutable caching, and edge headers", async () => {
  const env = createMockEnv({
    "index.html": { body: "<h1>Kwarto ni Jaztin</h1>" },
    "assets/index-abc123.js": { body: "console.log(1)" },
    "room/room_baked.glb": { body: "glTF" },
    "profile.md": { body: "# Jaztin" },
  });

  const htmlRes = await worker.fetch(new Request("https://portfolio.workers.dev/"), env, mockCtx);
  assert.equal(htmlRes.status, 200);
  assert.equal(htmlRes.headers.get("Content-Type"), "text/html; charset=utf-8");
  assert.equal(htmlRes.headers.get("X-Edge-Cache"), "MISS");

  const jsRes = await worker.fetch(new Request("https://portfolio.workers.dev/assets/index-abc123.js"), env, mockCtx);
  assert.equal(jsRes.headers.get("Content-Type"), "application/javascript; charset=utf-8");
  assert.match(jsRes.headers.get("Cache-Control"), /immutable/);

  const glbRes = await worker.fetch(new Request("https://portfolio.workers.dev/room/room_baked.glb"), env, mockCtx);
  assert.equal(glbRes.headers.get("Content-Type"), "model/gltf-binary");

  const mdRes = await worker.fetch(new Request("https://portfolio.workers.dev/profile.md"), env, mockCtx);
  assert.equal(mdRes.headers.get("Content-Type"), "text/markdown; charset=utf-8");
});

test("Conditional GET returns 304 and invalid/missing paths return 400/404", async () => {
  const env = createMockEnv({ "styles.css": { body: "body{}", etag: '"v1"' } });

  const notMod = await worker.fetch(
    new Request("https://portfolio.workers.dev/styles.css", { headers: { "If-None-Match": '"v1"' } }),
    env,
    mockCtx
  );
  assert.equal(notMod.status, 304);

  const bad = await worker.fetch(new Request("https://portfolio.workers.dev/%E0%A4%A"), env, mockCtx);
  assert.equal(bad.status, 400);

  const missing = await worker.fetch(new Request("https://portfolio.workers.dev/missing.png"), env, mockCtx);
  assert.equal(missing.status, 404);
});
