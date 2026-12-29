/* Marvz Studio · admin sign-in gate (Cloudflare Pages middleware for /admin/*).

   Nothing under /admin/ is served until the visitor signs in with the admin username and
   password. They live only in the Pages project's encrypted environment variables:
     ADMIN_USER, ADMIN_PASS  the credentials
     ADMIN_SECRET            a long random string that signs the session cookie
   Never commit them. A successful sign-in sets an HttpOnly, Secure, SameSite=Strict cookie
   for 7 days. /admin/logout clears the cookie.

   Wrong attempts are slowed down, and after 8 tries in an hour an IP address is locked out
   until the next hour. The counter is in D1 (binding DB, migrations/0002_rate_limits.sql).
   If a try can't be counted, nobody gets in. */

const COOKIE = "mz_admin";
const DAYS = 7;
const TRIES_PER_HOUR = 8;
const enc = new TextEncoder();

async function hmac(secret, msg) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(msg));
  return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/* Constant-time comparison of two strings (compares their HMACs, so lengths don't leak). */
async function same(secret, a, b) {
  const [x, y] = await Promise.all([hmac(secret, "c:" + a), hmac(secret, "c:" + b)]);
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.min(x.length, y.length); i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return d === 0;
}

export async function makeSession(secret, now = Date.now()) {
  const exp = Math.floor(now / 1000) + DAYS * 86400;
  return `${exp}.${await hmac(secret, "s:" + exp)}`;
}

export async function validSession(secret, value, now = Date.now()) {
  if (!value || !secret) return false;
  const [exp, sig] = value.split(".");
  if (!/^\d+$/.test(exp || "") || !sig) return false;
  if (Number(exp) < Math.floor(now / 1000)) return false;
  return same(secret, sig, await hmac(secret, "s:" + exp));
}

/* Counts this try and returns how many the address has made this hour. */
async function countTry(db, key) {
  const row = await db.prepare(`INSERT INTO rate_buckets (kind, key, window_start, n) VALUES ('admin', ?1, ?2, 1)
    ON CONFLICT (kind, key, window_start) DO UPDATE SET n = n + 1 RETURNING n`).bind(key, new Date().toISOString().slice(0, 13)).first();
  return Number(row.n);
}

const cookieOf = (req, name) => {
  const m = (req.headers.get("cookie") || "").match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  return m ? decodeURIComponent(m[1]) : "";
};

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function loginPage(error = "", status = 200) {
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sign in · Marvz Studio admin</title><meta name="robots" content="noindex, nofollow">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wdth,wght@12..96,75..100,300..800&family=Geist:wght@400..600&family=Geist+Mono:wght@400;500&display=swap">
<style>
*{box-sizing:border-box}html,body{margin:0;min-height:100%}
body{display:grid;place-items:center;min-height:100svh;padding:24px;background:#ffd21f;color:#0d0a0a;font:16px/1.5 Geist,system-ui,sans-serif;overflow:hidden;position:relative}
body::before{content:"";position:absolute;right:-9vmax;top:-9vmax;width:36vmax;aspect-ratio:1;background:#ff4f9a;clip-path:polygon(100% 50%,90.2% 58%,96.2% 69.1%,84.1% 72.8%,85.4% 85.4%,72.8% 84.1%,69.1% 96.2%,58% 90.2%,50% 100%,42% 90.2%,30.9% 96.2%,27.2% 84.1%,14.6% 85.4%,15.9% 72.8%,3.8% 69.1%,9.8% 58%,0% 50%,9.8% 42%,3.8% 30.9%,15.9% 27.2%,14.6% 14.6%,27.2% 15.9%,30.9% 3.8%,42% 9.8%,50% 0%,58% 9.8%,69.1% 3.8%,72.8% 15.9%,85.4% 14.6%,84.1% 27.2%,96.2% 30.9%,90.2% 42%);animation:s 26s linear infinite}
body::after{content:"";position:absolute;left:-12vmax;bottom:-18vmax;width:46vmax;aspect-ratio:1;border-radius:50%;background:#ffe36b;z-index:-1}
@keyframes s{to{transform:rotate(360deg)}}
form{position:relative;z-index:1;width:min(420px,100%);padding:34px;border-radius:30px;background:#fff;box-shadow:0 50px 90px -35px rgba(20,10,8,.6);animation:in .8s cubic-bezier(.16,1,.3,1)}
@keyframes in{from{opacity:0;transform:translateY(24px) scale(.97)}}
.brand{display:flex;align-items:center;gap:10px;font:700 22px/1 "Bricolage Grotesque",sans-serif;letter-spacing:-.04em}.brand b{color:#ff3831}
.brand svg{width:40px;height:40px}
.eye{margin:22px 0 0;font:500 11.5px/1 "Geist Mono",monospace;letter-spacing:.14em;text-transform:uppercase;display:flex;align-items:center;gap:8px}.eye i{width:22px;height:4px;border-radius:4px;background:#ff4f9a}
h1{margin:12px 0 22px;font:700 40px/.98 "Bricolage Grotesque",sans-serif;letter-spacing:-.04em}
label{display:grid;gap:6px;margin-top:14px;font-size:14px;font-weight:500}
input{width:100%;height:50px;padding:0 16px;border:1px solid #ebe4e1;border-radius:14px;background:#f7f3f1;font:16px Geist,sans-serif;color:#0d0a0a}
input:focus{outline:none;border-color:#0d0a0a;background:#fff}
button{width:100%;height:52px;margin-top:22px;border:0;border-radius:999px;background:#0d0a0a;color:#fff;font:600 16px Geist,sans-serif;cursor:pointer;transition:transform .4s cubic-bezier(.34,1.56,.64,1)}
button:hover{transform:translateY(-2px)}
.err{margin:16px 0 0;padding:10px 14px;border-radius:12px;background:#ffe1df;color:#c81e14;font-size:14px;font-weight:500}
.back{display:block;margin-top:18px;text-align:center;font-size:14px;color:#3f3836}
@media (prefers-reduced-motion:reduce){body::before,form{animation:none}}
</style></head><body>
<form method="post" action="/admin/login" autocomplete="on">
  <div class="brand"><svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="#ff3831"/><path d="M32 13c13 0 20 8 20 21 0 13-9 22-20 22S12 47 12 34c0-13 7-21 20-21z" fill="#d9996f"/><path d="M12 33c-2-15 6-24 20-24 12 0 20 6 21 17-3-5-7-8-12-9-7 3-15 3-22 1-4 3-6 9-7 15z" fill="#141010"/><ellipse cx="25" cy="35" rx="4.6" ry="5.4" fill="#fff"/><ellipse cx="39" cy="35" rx="4.6" ry="5.4" fill="#fff"/><circle cx="25.5" cy="36" r="2.8" fill="#2a170b"/><circle cx="39.5" cy="36" r="2.8" fill="#2a170b"/><path d="M26 45c4 4 8 4 12 0" stroke="#5b1d16" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg><span>Marvz<b>.</b></span></div>
  <p class="eye"><i></i>Admin</p>
  <h1>Welcome back.</h1>
  <label>Username<input name="user" autocomplete="username" required autofocus></label>
  <label>Password<input name="pass" type="password" autocomplete="current-password" required></label>
  ${error ? `<p class="err" role="alert">${esc(error)}</p>` : ""}
  <button type="submit">Sign in</button>
  <a class="back" href="/">Back to marvzstudio.com</a>
</form>
</body></html>`;
  return new Response(html, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", "x-frame-options": "DENY" } });
}

export async function onRequest(context) {
  const { request, env, next } = context;
  const url = new URL(request.url);
  const secret = env.ADMIN_SECRET;
  if (!env.ADMIN_USER || !env.ADMIN_PASS || !secret) {
    return new Response("The admin is locked: ADMIN_USER, ADMIN_PASS and ADMIN_SECRET are not set on this deployment.", { status: 503, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
  }
  const secure = url.protocol === "https:" ? "; Secure" : "";

  if (url.pathname === "/admin/logout") {
    return new Response(null, { status: 303, headers: { location: "/admin/", "set-cookie": `${COOKIE}=; Path=/admin; HttpOnly; SameSite=Strict; Max-Age=0${secure}`, "cache-control": "no-store" } });
  }

  if (url.pathname === "/admin/login" && request.method === "POST") {
    const key = await hmac(secret, "ip:" + (request.headers.get("cf-connecting-ip") || ""));
    let tries;
    try { tries = await countTry(env.DB, key); }
    catch (e) { return loginPage("Sign-in isn't available right now. Try again in a few minutes.", 503); }
    if (tries > TRIES_PER_HOUR) return loginPage("Too many tries. Wait an hour, then try again.", 429);
    const form = await request.formData().catch(() => null);
    const user = String(form?.get("user") || "").slice(0, 200);
    const pass = String(form?.get("pass") || "").slice(0, 200);
    const ok = (await same(secret, user, env.ADMIN_USER)) & (await same(secret, pass, env.ADMIN_PASS));
    if (!ok) {
      await new Promise((r) => setTimeout(r, 900)); // slow down guessing
      return loginPage("That username and password don't match.", 401);
    }
    try { await env.DB.prepare("DELETE FROM rate_buckets WHERE kind = 'admin' AND key = ?1").bind(key).run(); } catch (e) { /* the hour runs out by itself */ }
    return new Response(null, { status: 303, headers: { location: "/admin/", "set-cookie": `${COOKIE}=${await makeSession(secret)}; Path=/admin; HttpOnly; SameSite=Strict; Max-Age=${DAYS * 86400}${secure}`, "cache-control": "no-store" } });
  }

  if (await validSession(secret, cookieOf(request, COOKIE))) {
    const res = await next();
    const out = new Response(res.body, res);
    out.headers.set("cache-control", "no-store");
    out.headers.set("x-robots-tag", "noindex");
    return out;
  }
  return loginPage();
}
