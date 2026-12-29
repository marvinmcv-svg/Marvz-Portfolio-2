/* Tests the admin sign-in gate (functions/admin/_middleware.js) without Cloudflare.
   Run: node tests/admin.functions.test.mjs */
import assert from "node:assert/strict";
import { onRequest, makeSession, validSession } from "../functions/admin/_middleware.js";

const ENV = { ADMIN_USER: "test-user", ADMIN_PASS: "test-pass-123", ADMIN_SECRET: "a-long-random-test-secret" };
const ORIGIN = "https://marvzstudio.com";
let passed = 0;
const ok = (name, cond) => { assert.ok(cond, name); passed++; console.log("  ✓", name); };
const run = (req, env = ENV) => onRequest({ request: req, env, next: async () => new Response("ADMIN APP", { status: 200, headers: { "content-type": "text/html" } }) });
const form = (user, pass) => new Request(`${ORIGIN}/admin/login`, { method: "POST", body: new URLSearchParams({ user, pass }) });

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

// Sign out
r = await run(new Request(`${ORIGIN}/admin/logout`));
ok("sign out clears the cookie", r.status === 303 && /Max-Age=0/.test(r.headers.get("set-cookie") || ""));

console.log(`\n${passed} passed`);
