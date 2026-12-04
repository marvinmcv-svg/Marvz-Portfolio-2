/* Cloudflare Pages Function · GET /api/speed?url=https://example.com
   Runs Google PageSpeed Insights (mobile, performance only) for the Leak Scan and
   returns { score, lcp }. Results are cached for 6 hours per address.
   Optional variable PSI_API_KEY (a free Google Cloud API key with the PageSpeed
   Insights API enabled) lifts Google's shared rate limit. Without it the call is
   anonymous, and the page falls back to calling Google from the browser. */

const json = (data, status = 200, extra = {}) => new Response(JSON.stringify(data), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra },
});

export function checkUrl(raw) {
  let u;
  try { u = new URL(raw); } catch (e) { return null; }
  if (!/^https?:$/.test(u.protocol) || u.username || u.password) return null;
  const h = u.hostname.toLowerCase();
  if (!h.includes(".") || h.endsWith(".local") || h.endsWith(".internal") || h === "localhost") return null;
  if (/^[\d.]+$/.test(h) || h.includes(":") || h.startsWith("[")) return null; // no IP addresses
  u.hash = "";
  return u.href;
}

export async function onRequestGet({ request, env, waitUntil }) {
  const target = checkUrl(new URL(request.url).searchParams.get("url") || "");
  if (!target) return json({ error: "bad_url" }, 400);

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
