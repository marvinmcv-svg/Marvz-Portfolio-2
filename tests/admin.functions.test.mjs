/* Tests /api/admin/* without Cloudflare or GitHub: Node's SQLite stands in for D1 and fetch is stubbed.
   Run: node tests/admin.functions.test.mjs */
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import * as session from "../functions/api/admin/session.js";
import { onRequest as gh, writeBody } from "../functions/api/admin/gh/[[path]].js";
import { sessionCookie, signedIn } from "../functions/_lib/admin-auth.js";

const sqlite = new DatabaseSync(":memory:");
for (const f of ["0001_leads.sql", "0002_rate_limits.sql"]) sqlite.exec(readFileSync(new URL(`../migrations/${f}`, import.meta.url), "utf8"));
const DB = { prepare(sql) {
  const st = sqlite.prepare(sql.replace(/\?(\d+)/g, "?")); let args = [];
  return { bind(...a) { args = a; return this; }, async first() { return st.get(...args) ?? null; }, async run() { return st.run(...args); } };
} };
const env = { DB, ADMIN_USER: "test-user", ADMIN_PASSWORD: "test-pass", ADMIN_GITHUB_TOKEN: "test-gh-token" };
const O = "https://marvzstudio.com", A = "a".repeat(40);
const login = (body, { ip = "1.1.1.1", origin = O, e = env } = {}) => session.onRequestPost({ env: e, request: new Request(`${O}/api/admin/session`, { method: "POST", headers: { origin, "cf-connecting-ip": ip }, body: JSON.stringify(body) }) });
const good = { user: "test-user", password: "test-pass" };

let calls = [], githubStatus = 200;
globalThis.fetch = async (url, init = {}) => {
  calls.push({ url: String(url), method: init.method || "GET", auth: init.headers?.authorization, body: init.body });
  return new Response(JSON.stringify({ default_branch: "claude/live" }), { status: githubStatus });
};

// Sign in
let r = await login(good);
assert.equal(r.status, 200);
const set = r.headers.get("set-cookie");
assert.match(set, /^__Host-marvz_admin=.*HttpOnly; Secure; SameSite=Strict$/);
assert.match((await login({ ...good, remember: true })).headers.get("set-cookie"), /Max-Age=2592000$/);
const cookie = set.split(";")[0];
assert.equal((await login({ ...good, password: "nope" })).status, 401);
assert.equal((await login({ ...good, user: "nope" })).status, 401);
assert.equal((await login({ user: 1 })).status, 400);
assert.equal((await login(good, { origin: "https://evil.example" })).status, 403);
for (const k of ["DB", "ADMIN_USER", "ADMIN_PASSWORD", "ADMIN_GITHUB_TOKEN"]) assert.equal((await login(good, { e: { ...env, [k]: undefined } })).status, 503, k);
assert.equal((await login(good, { e: { ...env, DB: { prepare() { throw new Error("down"); } } } })).status, 503, "fails closed");

// Lockout after 8 tries, for that address only, even with the right password
for (let i = 0; i < 8; i++) assert.equal((await login({ ...good, password: "x" }, { ip: "2.2.2.2" })).status, 401);
assert.equal((await login(good, { ip: "2.2.2.2" })).status, 429);
assert.equal((await login(good, { ip: "3.3.3.3" })).status, 200);

// Cookie
const withCookie = (c) => new Request(O, { headers: { cookie: c } });
assert.equal(await signedIn(withCookie(cookie), env), true);
assert.equal(await signedIn(withCookie(cookie.replace(/=\d/, "=9")), env), false, "edited expiry");
assert.equal(await signedIn(withCookie(cookie), { ...env, ADMIN_PASSWORD: "changed" }), false);
assert.equal(await signedIn(withCookie((await sessionCookie(env, false, Date.now() - 13 * 3600e3)).split(";")[0]), env), false, "expired");
assert.equal(await signedIn(withCookie(""), env), false);
assert.deepEqual(await (await session.onRequestGet({ request: withCookie(cookie), env })).json(), { configured: true, signedIn: true });
assert.deepEqual(await (await session.onRequestGet({ request: withCookie(cookie), env: {} })).json(), { configured: false, signedIn: false });

// GitHub proxy
const call = (path, { method = "GET", body, c = cookie, origin = O } = {}) => gh({ env, request: new Request(`${O}/api/admin/gh${path}`, { method, headers: { cookie: c, origin }, body: body && JSON.stringify(body) }) });
calls = [];
assert.equal((await call("", { c: "" })).status, 401);
assert.equal((await call("/git/blobs", { method: "POST", body: { content: "eA==", encoding: "base64" }, origin: "https://evil.example" })).status, 403);
for (const p of ["/actions/secrets", "/contents/functions/api/lead.js", "/contents/content.js?ref=main", "/collaborators"]) assert.equal((await call(p)).status, 403, p);
assert.equal((await call("/git/refs/heads/x", { method: "DELETE" })).status, 403);
assert.equal(calls.length, 0, "nothing refused reaches GitHub");
r = await call(`/contents/content.js?ref=${A}`);
assert.equal(r.status, 200);
assert.equal(calls[0].url, `https://api.github.com/repos/marvinmcv-svg/marvz-portfolio-2/contents/content.js?ref=${A}`);
assert.equal(calls[0].auth, "Bearer test-gh-token");
assert.equal((await call("/git/refs/heads/other", { method: "PATCH", body: { sha: A } })).status, 403);
calls = [];
assert.equal((await call("/git/refs/heads/claude%2Flive", { method: "PATCH", body: { sha: A, force: true } })).status, 200);
assert.deepEqual(JSON.parse(calls[1].body), { sha: A, force: false });
githubStatus = 401;
assert.equal((await call("")).status, 502, "a bad stored token is not a sign-out");

// Only content files can be written
const tree = (t) => writeBody("POST", "git/trees", { base_tree: A, tree: [t] });
assert.ok(tree({ path: "content.js", content: "x" }));
assert.ok(tree({ path: "assets/work/a-b-sm.webp", sha: null }));
for (const path of ["functions/api/lead.js", "admin/admin.js", "assets/work/../../x.webp", ".github/workflows/x.yml", "index.html"]) assert.equal(tree({ path, content: "x" }), null, path);
assert.equal(tree({ path: "content.js", sha: null }), null, "can't delete content.js");
assert.equal(writeBody("POST", "git/trees", { tree: [{ path: "content.js", content: "x" }] }), null, "needs a base tree");
console.log("admin functions: all checks passed");
