const PAGE_KEY = "resume";

const MIME_TYPES = {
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

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "SAMEORIGIN",
};

function jsonResponse(payload, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...SECURITY_HEADERS,
      ...extraHeaders,
    },
  });
}

function getCorsHeaders(request) {
  const origin = request.headers.get("Origin");
  if (!origin) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Accept",
    Vary: "Origin",
  };
}

function guessContentType(key, object) {
  if (object?.httpMetadata?.contentType) {
    return object.httpMetadata.contentType;
  }
  const dot = key.lastIndexOf(".");
  if (dot !== -1) {
    const ext = key.slice(dot).toLowerCase();
    if (MIME_TYPES[ext]) return MIME_TYPES[ext];
  }
  return "application/octet-stream";
}

function cacheControlFor(key) {
  if (key.startsWith("assets/")) {
    return "public, max-age=31536000, immutable";
  }
  if (key.endsWith(".glb") || key.endsWith(".webp") || key.endsWith(".woff2") || key.endsWith(".pdf")) {
    return "public, max-age=86400, s-maxage=604800";
  }
  if (key.endsWith(".html") || key.endsWith(".md") || key.endsWith(".txt") || key.endsWith(".xml")) {
    return "public, max-age=60, s-maxage=300, stale-while-revalidate=600";
  }
  return "public, max-age=3600, s-maxage=86400";
}

function normalizeObjectKey(pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded.includes("..") || decoded.includes("\\") || decoded.includes("\0")) {
    return null;
  }
  if (decoded === "/" || decoded === "") return "index.html";
  const trimmed = decoded.replace(/^\/+/, "");
  return trimmed.endsWith("/") ? `${trimmed}index.html` : trimmed;
}

async function getVisitCount(db) {
  const row = await db
    .prepare("SELECT count FROM visits WHERE page = ?1")
    .bind(PAGE_KEY)
    .first();
  return row ? Number(row.count) : 0;
}

async function incrementVisitCount(db) {
  const row = await db
    .prepare(
      `INSERT INTO visits (page, count, updated_at)
       VALUES (?1, 1, datetime('now'))
       ON CONFLICT(page) DO UPDATE
       SET count = count + 1, updated_at = datetime('now')
       RETURNING count`
    )
    .bind(PAGE_KEY)
    .first();
  return row ? Number(row.count) : 1;
}

function renderVisitorBadge(count) {
  const label = "portfolio visits";
  const value = Number(count).toLocaleString("en-US");
  const labelWidth = 108;
  const valueWidth = Math.max(46, value.length * 8 + 20);
  const totalWidth = labelWidth + valueWidth;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalWidth}" height="24" role="img" aria-label="${label}: ${value}">
  <rect width="${totalWidth}" height="24" rx="4" fill="#16185e"/>
  <rect x="${labelWidth}" width="${valueWidth}" height="24" rx="4" fill="#3034b8"/>
  <rect x="${labelWidth}" width="4" height="24" fill="#3034b8"/>
  <g fill="#ffffff" text-anchor="middle" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="11">
    <text x="${labelWidth / 2}" y="16">${label}</text>
    <text x="${labelWidth + valueWidth / 2}" y="16" font-weight="700">${value}</text>
  </g>
</svg>`;
}

function roundMs(value) {
  return Math.round(value * 10) / 10;
}

async function handleApi(request, env, pathname) {
  const cors = getCorsHeaders(request);

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors });
  }

  if (pathname === "/api/health") {
    return jsonResponse({ status: "ok", service: "jazjimenez-portfolio" }, 200, cors);
  }

  if (pathname === "/api/visits") {
    if (!env.VISITS_DB) {
      return jsonResponse({ error: "VISITS_DB binding is not configured" }, 500, cors);
    }

    const colo = request.cf?.colo || "LOCAL";

    if (request.method === "GET") {
      const count = await getVisitCount(env.VISITS_DB);
      return jsonResponse({ page: PAGE_KEY, count, colo }, 200, cors);
    }

    if (request.method === "POST") {
      const count = await incrementVisitCount(env.VISITS_DB);
      return jsonResponse({ page: PAGE_KEY, count, colo }, 200, cors);
    }

    return jsonResponse({ error: "Method not allowed" }, 405, {
      Allow: "GET, POST, OPTIONS",
      ...cors,
    });
  }

  if (pathname === "/api/edge" && request.method === "GET") {
    const cf = request.cf || {};

    let visits = null;
    let d1Ms = null;
    if (env.VISITS_DB) {
      const t0 = performance.now();
      visits = await getVisitCount(env.VISITS_DB);
      d1Ms = roundMs(performance.now() - t0);
    }

    let r2Ms = null;
    let r2Ready = false;
    if (env.SITE_BUCKET) {
      const t0 = performance.now();
      const head = typeof env.SITE_BUCKET.head === "function"
        ? await env.SITE_BUCKET.head("index.html")
        : await env.SITE_BUCKET.get("index.html");
      r2Ms = roundMs(performance.now() - t0);
      r2Ready = Boolean(head);
    }

    return jsonResponse(
      {
        colo: cf.colo || "LOCAL",
        city: cf.city || null,
        country: cf.country || null,
        protocol: cf.httpProtocol || "HTTP/2",
        tls: cf.tlsVersion || null,
        visits,
        d1Ms,
        r2Ms,
        r2Ready,
        stack: "Cloudflare Workers · R2 · D1 · Terraform · GitHub Actions",
      },
      200,
      cors
    );
  }

  if (pathname === "/api/badge.svg" && request.method === "GET") {
    if (!env.VISITS_DB) {
      return new Response("VISITS_DB not configured", { status: 500 });
    }
    const count = await getVisitCount(env.VISITS_DB);
    return new Response(renderVisitorBadge(count), {
      status: 200,
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "no-cache, no-store, must-revalidate",
        ...SECURITY_HEADERS,
      },
    });
  }

  return jsonResponse({ error: "Not found" }, 404, cors);
}

async function handleStaticAsset(request, env, ctx, pathname) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method Not Allowed", {
      status: 405,
      headers: { Allow: "GET, HEAD", ...SECURITY_HEADERS },
    });
  }

  const key = normalizeObjectKey(pathname);
  if (!key) {
    return new Response("Bad Request", { status: 400, headers: SECURITY_HEADERS });
  }

  if (!env.SITE_BUCKET) {
    return new Response("SITE_BUCKET binding is not configured", {
      status: 500,
      headers: SECURITY_HEADERS,
    });
  }

  const colo = request.cf?.colo || "LOCAL";
  const edgeCache = typeof caches !== "undefined" ? caches.default : null;
  const cacheKey = new Request(request.url, { method: "GET" });

  if (edgeCache && request.method === "GET") {
    const cached = await edgeCache.match(cacheKey);
    if (cached) {
      const hitHeaders = new Headers(cached.headers);
      hitHeaders.set("X-Edge-Cache", "HIT");
      hitHeaders.set("X-Edge-Colo", colo);
      return new Response(cached.body, { status: cached.status, headers: hitHeaders });
    }
  }

  const object = await env.SITE_BUCKET.get(key);
  if (!object) {
    return new Response("Not Found", { status: 404, headers: SECURITY_HEADERS });
  }

  const etag = object.httpEtag || (object.etag ? `"${object.etag}"` : null);
  const ifNoneMatch = request.headers.get("If-None-Match");
  if (etag && ifNoneMatch && ifNoneMatch === etag) {
    return new Response(null, {
      status: 304,
      headers: {
        ETag: etag,
        "Cache-Control": cacheControlFor(key),
        "X-Edge-Cache": "REVALIDATED",
        "X-Edge-Colo": colo,
        ...SECURITY_HEADERS,
      },
    });
  }

  const headers = new Headers({
    "Content-Type": guessContentType(key, object),
    "Cache-Control": cacheControlFor(key),
    "X-Edge-Cache": "MISS",
    "X-Edge-Colo": colo,
    ...SECURITY_HEADERS,
  });
  if (etag) {
    headers.set("ETag", etag);
  }

  const body = request.method === "HEAD" ? null : object.body;
  const response = new Response(body, { status: 200, headers });

  if (edgeCache && request.method === "GET") {
    const putPromise = edgeCache.put(cacheKey, response.clone());
    if (ctx && typeof ctx.waitUntil === "function") {
      ctx.waitUntil(putPromise);
    } else {
      await putPromise;
    }
  }

  return response;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/api/")) {
      try {
        return await handleApi(request, env, url.pathname);
      } catch (err) {
        return jsonResponse(
          { error: "Internal server error", detail: err?.message || "unknown" },
          500,
          getCorsHeaders(request)
        );
      }
    }

    return handleStaticAsset(request, env, ctx, url.pathname);
  },
};
