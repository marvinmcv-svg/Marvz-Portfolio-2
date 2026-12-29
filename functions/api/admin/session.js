/* Cloudflare Pages Function · /api/admin/session
   GET    → { configured, signedIn }
   POST   → signs in: { user, password, remember }
   DELETE → signs out
   Settings are listed in functions/_lib/admin-auth.js. */
import { json, configured, same, sha256, sessionCookie, clearCookie, signedIn, sameOrigin } from "../../_lib/admin-auth.js";

const MAX_BODY = 2048;
const TRIES_PER_HOUR = 8; // per IP address

export async function onRequestGet({ request, env }) {
  return json({ configured: configured(env), signedIn: await signedIn(request, env) });
}

export async function onRequestPost({ request, env }) {
  if (!sameOrigin(request)) return json({ error: "forbidden" }, 403);
  if (!configured(env) || !env.DB) return json({ error: "unconfigured" }, 503);
  const raw = await request.text();
  if (raw.length > MAX_BODY) return json({ error: "too_large" }, 413);
  let body;
  try { body = JSON.parse(raw); } catch (e) { return json({ error: "bad_json" }, 400); }
  if (typeof body?.user !== "string" || typeof body.password !== "string") return json({ error: "invalid" }, 400);

  // Count the attempt before checking it. If it can't be counted, nobody gets in.
  const ip = (request.headers.get("cf-connecting-ip") || "").slice(0, 64);
  const key = await sha256(`${env.LEAD_SALT || "marvz"}|${ip}`);
  const hour = new Date().toISOString().slice(0, 13);
  try {
    const row = await env.DB.prepare(`INSERT INTO rate_buckets (kind, key, window_start, n) VALUES ('admin', ?1, ?2, 1)
      ON CONFLICT (kind, key, window_start) DO UPDATE SET n = n + 1 RETURNING n`).bind(key, hour).first();
    if (!row) throw new Error("not counted");
    if (Number(row.n) > TRIES_PER_HOUR) return json({ error: "rate_limited" }, 429);
  } catch (e) { return json({ error: "unavailable" }, 503); }

  const [userOk, passOk] = await Promise.all([same(body.user.trim(), env.ADMIN_USER.trim()), same(body.password, env.ADMIN_PASSWORD)]);
  if (!userOk || !passOk) return json({ error: "wrong" }, 401);

  try { await env.DB.prepare("DELETE FROM rate_buckets WHERE kind = 'admin' AND key = ?1").bind(key).run(); } catch (e) { /* the hour runs out by itself */ }
  return json({ ok: true }, 200, { "set-cookie": await sessionCookie(env, body.remember === true) });
}

export async function onRequestDelete({ request }) {
  if (!sameOrigin(request)) return json({ error: "forbidden" }, 403);
  return json({ ok: true }, 200, { "set-cookie": clearCookie });
}
