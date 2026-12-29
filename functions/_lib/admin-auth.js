/* Shared by /api/admin/*: who may use the admin, and the signed session cookie.

   Settings (Cloudflare dashboard → Workers & Pages → this project → Settings → Variables and Secrets):
     ADMIN_USER          secret. The username.
     ADMIN_PASSWORD      secret. The password.
     ADMIN_GITHUB_TOKEN  secret. Fine-grained GitHub token for this repository only,
                         Contents: Read and write. It never reaches the browser.
     DB                  D1 binding, with migrations/0002_rate_limits.sql (sign-in attempt counter).
     LEAD_SALT           optional. Mixed into the IP hash, as in /api/lead.

   The cookie is signed with a key made from the password and the GitHub token, so changing
   either one signs every device out. */

export const COOKIE = "__Host-marvz_admin";
const enc = new TextEncoder();

export const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
});

export const configured = (env) => !!(env.ADMIN_USER && env.ADMIN_PASSWORD && env.ADMIN_GITHUB_TOKEN);

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
export const sha256 = async (s) => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));

// Compare digests, so the time taken says nothing about where two values differ.
export async function same(a, b) {
  const [x, y] = await Promise.all([sha256(String(a)), sha256(String(b))]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

async function sign(env, text) {
  const secret = enc.encode(JSON.stringify([env.ADMIN_USER, env.ADMIN_PASSWORD, env.ADMIN_GITHUB_TOKEN]));
  const key = await crypto.subtle.importKey("raw", secret, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, enc.encode(`marvz-admin|${text}`)));
}

export async function sessionCookie(env, remember, now = Date.now()) {
  const seconds = remember ? 30 * 86400 : 12 * 3600;
  const exp = String(now + seconds * 1000);
  return `${COOKIE}=${exp}.${await sign(env, exp)}; Path=/; HttpOnly; Secure; SameSite=Strict${remember ? `; Max-Age=${seconds}` : ""}`;
}
export const clearCookie = `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;

export async function signedIn(request, env, now = Date.now()) {
  if (!configured(env)) return false;
  const raw = (request.headers.get("cookie") || "").split(/;\s*/).find((c) => c.startsWith(COOKIE + "="));
  const m = /^(\d{1,16})\.([0-9a-f]{64})$/.exec(raw ? raw.slice(COOKIE.length + 1) : "");
  if (!m || Number(m[1]) <= now) return false;
  return same(m[2], await sign(env, m[1]));
}

// Writes must come from this site's own pages.
export const sameOrigin = (request) => request.headers.get("origin") === new URL(request.url).origin;
