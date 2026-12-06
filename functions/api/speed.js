/* Cloudflare Pages Function · GET /api/speed?url=https://example.com
   Runs Google PageSpeed Insights (mobile, performance only) for an allowlisted
   hostname and returns { score, lcp }. Results are cached for 6 hours per address.

   The scan measures the visitor's own site. That URL is not on the allowlist, so
   this function refuses it and the page calls Google from the browser instead.
   The proxy exists for this site (and any host you add), not as an open PageSpeed client.

   A request is allowed when the hostname is on the allowlist, or when it presents
   SPEED_TOKEN (Authorization: Bearer). Either way, one IP can only call this
   SPEED_PER_HOUR times an hour (default 12). Unique URLs do not bypass that cap.
   The counter is stored in D1 (migrations/0002_rate_limits.sql). If that table
   cannot be written, the function fails closed and does not call Google.

   Settings:
     SPEED_ALLOW_HOSTS  optional comma-separated hostnames, added to
                        marvzstudio.com, www.marvzstudio.com,
                        marvzstudio.co.uk and www.marvzstudio.co.uk
     SPEED_TOKEN        secret. Lets a caller analyse a hostname that is not listed.
                        Send it as "Authorization: Bearer <token>". Not a query param.
     SPEED_PER_HOUR     optional, default 12, maximum 120
     PSI_API_KEY        optional Google key. Only sent for allowed requests.
     LEAD_SALT          optional. Mixed into the IP hash. Same salt as /api/lead.
     DB                 D1 binding. Required for the durable per-IP counter. */

const DEFAULT_HOSTS = ["marvzstudio.com", "www.marvzstudio.com", "marvzstudio.co.uk", "www.marvzstudio.co.uk"];
const PER_HOUR_DEFAULT = 12;

const json = (data, status = 200, extra = {}) => new Response(JSON.stringify(data), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra },
});

function safeHostname(h) {
  if (!h || h.length > 253 || !h.includes(".")) return false;
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal")) return false;
  if (/^[\d.]+$/.test(h) || h.includes(":") || h.includes("[") || h.includes("]")) return false;
  if (!/^[a-z0-9.-]+$/.test(h) || h.startsWith(".") || h.endsWith(".") || h.includes("..")) return false;
  return true;
}

export function checkUrl(raw) {
  let u;
  try { u = new URL(raw); } catch (e) { return null; }
  if (!/^https?:$/.test(u.protocol) || u.username || u.password) return null;
  const h = u.hostname.toLowerCase();
  if (!safeHostname(h)) return null;
  u.hash = "";
  return u.href;
}

export function allowedHost(hostname, env) {
  const h = String(hostname || "").toLowerCase();
  if (DEFAULT_HOSTS.includes(h)) return true;
  const extras = String((env && env.SPEED_ALLOW_HOSTS) || "")
    .split(",")
    .map((s) => s.trim().toLowerCase().replace(/\.$/, ""))
    .filter(safeHostname);
  return extras.includes(h);
}

function perHour(env) {
  const n = Number(env.SPEED_PER_HOUR);
  if (!Number.isFinite(n) || n <= 0) return PER_HOUR_DEFAULT;
  return Math.min(Math.floor(n), 120);
}

function bearer(request) {
  const h = request.headers.get("authorization") || "";
  const m = /^Bearer\s+(\S+)$/i.exec(h);
  if (!m) return "";
  return m[1].length > 256 ? "" : m[1];
}

async function sha256(s) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Compare digests so the check does not stop at the first differing character.
async function tokenMatches(expected, provided) {
  if (typeof expected !== "string" || !expected || typeof provided !== "string" || !provided) return false;
  if (expected.length > 256 || provided.length > 256) return false;
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(expected)),
    crypto.subtle.digest("SHA-256", enc.encode(provided)),
  ]);
  const aa = new Uint8Array(a), bb = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < aa.length; i++) diff |= aa[i] ^ bb[i];
  return diff === 0;
}

// Per-isolate fallback used only when D1 is not bound. Production uses the table.
const memoryHits = new Map();

function bumpMemory(key, window) {
  const slot = memoryHits.get(key);
  if (!slot || slot.window !== window) {
    if (memoryHits.size > 1000) memoryHits.clear();
    memoryHits.set(key, { window, n: 1 });
    return 1;
  }
  slot.n += 1;
  return slot.n;
}

async function countHit(env, key) {
  const window = new Date().toISOString().slice(0, 13);
  if (!env.DB) return bumpMemory(key, window);
  await env.DB.prepare(`INSERT INTO rate_buckets (kind, key, window_start, n) VALUES ('speed', ?1, ?2, 1)
    ON CONFLICT (kind, key, window_start) DO UPDATE SET n = n + 1`).bind(key, window).run();
  const row = await env.DB.prepare("SELECT n FROM rate_buckets WHERE kind = 'speed' AND key = ?1 AND window_start = ?2").bind(key, window).first();
  return row ? Number(row.n) : 1;
}

export async function onRequestGet({ request, env, waitUntil }) {
  const target = checkUrl(new URL(request.url).searchParams.get("url") || "");
  if (!target) return json({ error: "bad_url" }, 400);

  const host = new URL(target).hostname;
  const tokenOk = await tokenMatches(env.SPEED_TOKEN, bearer(request));
  if (!allowedHost(host, env) && !tokenOk) return json({ error: "forbidden" }, 403);

  const ip = (request.headers.get("cf-connecting-ip") || "").slice(0, 64);
  const ipHash = await sha256(ip + (env.LEAD_SALT || "marvz"));
  let n;
  try {
    n = await countHit(env, ipHash);
  } catch (e) {
    return json({ error: "rate_unavailable" }, 503);
  }
  if (n > perHour(env)) return json({ error: "rate_limited" }, 429);

  const cache = typeof caches !== "undefined" ? caches.default : null;
  const key = new Request(`https://speed-cache.marvz/${encodeURIComponent(target)}`);
  if (cache) { const hit = await cache.match(key); if (hit) return hit; }

  const api = new URL("https://www.googleapis.com/pagespeedonline/v5/runPagespeed");
  api.searchParams.set("url", target);
  api.searchParams.set("strategy", "mobile");
  api.searchParams.set("category", "performance");
  if (env.PSI_API_KEY) api.searchParams.set("key", env.PSI_API_KEY);

  let data;
  try {
    const r = await fetch(api.href);
    if (!r.ok) return json({ error: "upstream", status: r.status }, 502);
    data = await r.json();
  } catch (e) { return json({ error: "upstream" }, 502); }
  const lr = data && data.lighthouseResult;
  if (!lr || !lr.categories || !lr.categories.performance) return json({ error: "no_result" }, 502);
  const lcp = lr.audits && lr.audits["largest-contentful-paint"];
  const out = json({ score: Math.round((lr.categories.performance.score || 0) * 100), lcp: lcp ? Math.round(lcp.numericValue / 100) / 10 : null }, 200, { "cache-control": "public, max-age=21600" });
  if (cache) { const p = cache.put(key, out.clone()); if (waitUntil) waitUntil(p); }
  return out;
}
