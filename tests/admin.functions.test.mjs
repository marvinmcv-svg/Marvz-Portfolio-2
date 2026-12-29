/* Tests the admin sign-in gate (functions/admin/_middleware.js) without Cloudflare.
   Run: node tests/admin.functions.test.mjs */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { onRequest, makeSession, validSession } from "../functions/admin/_middleware.js";

// Node's SQLite stands in for D1, with the real migrations.
const sqlite = new DatabaseSync(":memory:");
for (const f of ["0001_leads.sql", "0002_rate_limits.sql"]) sqlite.exec(readFileSync(new URL(`../migrations/${f}`, import.meta.url), "utf8"));
const DB = { prepare(sql) {
  const st = sqlite.prepare(sql.replace(/\?(\d+)/g, "?")); let args = [];
  return { bind(...a) { args = a; return this; }, async first() { return st.get(...args) ?? null; }, async run() { return st.run(...args); } };
} };

const ENV = { DB, ADMIN_USER: "test-user", ADMIN_PASS: "test-pass-123", ADMIN_SECRET: "a-long-random-test-secret" };
const ORIGIN = "https://marvzstudio.com";
let passed = 0;
const ok = (name, cond) => { assert.ok(cond, name); passed++; console.log("  ✓", name); };
const run = (req, env = ENV) => onRequest({ request: req, env, next: async () => new Response("ADMIN APP", { status: 200, headers: { "content-type": "text/html" } }) });
const form = (user, pass, ip = "1.1.1.1") => new Request(`${ORIGIN}/admin/login`, { method: "POST", headers: { "cf-connecting-ip": ip }, body: new URLSearchParams({ user, pass }) });

// Locked when the secrets are missing
let r = await run(new Request(`${ORIGIN}/admin/`), {});
ok("locked (503) when the admin secrets are not set", r.status === 503);

// No cookie: the sign-in page, never the app
r = await run(new Request(`${ORIGIN}/admin/`));
let body = await r.text();
ok("no session shows the sign-in page", r.status === 200 && /Welcome back/.test(body) && !/ADMIN APP/.test(body));
r = await run(new Request(`${ORIGIN}/admin/admin.js`));
ok("admin files are hidden without a session", !/ADMIN APP/.test(await r.text()));
ok("sign-in page is not cached or indexed", r.headers.get("cache-control") === "no-store" && r.headers.get("x-robots-tag") === "noindex");

// Wrong credentials
r = await run(form("test-user", "nope"));
ok("wrong password is refused with 401", r.status === 401 && /don.{0,6}t match/.test(await r.text()) && !r.headers.get("set-cookie"));
r = await run(form("someone", "test-pass-123"));
ok("wrong username is refused", r.status === 401);

// Right credentials
r = await run(form("test-user", "test-pass-123"));
const cookie = r.headers.get("set-cookie") || "";
ok("right credentials redirect to the admin", r.status === 303 && r.headers.get("location") === "/admin/");
ok("session cookie is HttpOnly, Secure, SameSite=Strict, scoped to /admin", /mz_admin=\d+\.[\w-]+/.test(cookie) && /HttpOnly/.test(cookie) && /Secure/.test(cookie) && /SameSite=Strict/.test(cookie) && /Path=\/admin/.test(cookie));
const value = cookie.match(/mz_admin=([^;]+)/)[1];
r = await run(new Request(`${ORIGIN}/admin/`, { headers: { cookie: `mz_admin=${value}` } }));
ok("a valid session serves the admin app", (await r.text()) === "ADMIN APP" && r.headers.get("cache-control") === "no-store");

// Tampered, forged and expired sessions
const [exp, sig] = value.split(".");
r = await run(new Request(`${ORIGIN}/admin/`, { headers: { cookie: `mz_admin=${Number(exp) + 9999}.${sig}` } }));
ok("a tampered expiry is refused", !/ADMIN APP/.test(await r.text()));
const forged = await makeSession("another-secret");
ok("a session signed with another secret is refused", !(await validSession(ENV.ADMIN_SECRET, forged)));
const old = await makeSession(ENV.ADMIN_SECRET, Date.now() - 8 * 86400 * 1000);
ok("an expired session is refused", !(await validSession(ENV.ADMIN_SECRET, old)));

// Lockout
const wrong = await Promise.all(Array.from({ length: 8 }, () => run(form("test-user", "nope", "2.2.2.2"))));
ok("eight wrong tries are refused one by one", wrong.every((x) => x.status === 401));
r = await run(form("test-user", "test-pass-123", "2.2.2.2"));
ok("then the address is locked out, even with the right password", r.status === 429 && !r.headers.get("set-cookie") && /Too many tries/.test(await r.text()));
ok("another address can still sign in", (await run(form("test-user", "test-pass-123", "3.3.3.3"))).status === 303);
for (let i = 0; i < 7; i++) await run(form("test-user", "nope", "4.4.4.4"));
await run(form("test-user", "test-pass-123", "4.4.4.4"));
ok("signing in resets the count", (await run(form("test-user", "nope", "4.4.4.4"))).status === 401);
for (const db of [undefined, { prepare() { throw new Error("down"); } }]) {
  r = await run(form("test-user", "test-pass-123"), { ...ENV, DB: db });
  ok(`no sign-in when tries can't be counted (${db ? "database error" : "no database"})`, r.status === 503 && !r.headers.get("set-cookie"));
}

// Sign out
r = await run(new Request(`${ORIGIN}/admin/logout`));
ok("sign out clears the cookie", r.status === 303 && /Max-Age=0/.test(r.headers.get("set-cookie") || ""));

console.log(`\n${passed} passed`);
