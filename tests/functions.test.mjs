/* Tests the Pages Functions without Cloudflare: a D1 stand-in backed by Node's
   built-in SQLite runs the real migrations and queries, and fetch is stubbed.
   Run: node tests/functions.test.mjs */
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { onRequestPost, onRequestGet as leadGet, clean } from "../functions/api/lead.js";
import { onRequestGet, checkUrl } from "../functions/api/speed.js";

const sqlite = new DatabaseSync(":memory:");
for (const file of ["0001_leads.sql", "0002_rate_limits.sql"]) {
  sqlite.exec(readFileSync(new URL(`../migrations/${file}`, import.meta.url), "utf8"));
}
const DB = {
  prepare(sql) {
    const st = sqlite.prepare(sql.replace(/\?(\d+)/g, "?"));
    let args = [];
    return {
      bind(...a) { args = a; return this; },
      async first() { return st.get(...args); },
      async run() { return st.run(...args); },
    };
  },
};

const ORIGIN = "https://marvzstudio.com";
const SECRET = "test-secret";
const lead = (over = {}) => ({
  lang: "en", market: "US", currency: "USD", headline: 5, source: "test", hp: "",
  contact: { name: "Ana", business: "Café Sol", email: "ana@example.com", whatsapp: "+1 555", website: "https://cafesol.com" },
  answers: { sector: "food", volume: 900, value: 30, site: "outdated", reply: "day", online: "phone", mid: "mid", maps: "few" },
  speed: { score: 41, lcp: 5.2 }, qual: { budget: "fullhouse", authority: "me", timeline: "now" }, qualified: true, recommended: "fullhouse",
  result: { revenue: 27000, leak: 7600, fixed: 30800, leaks: [{ id: "hours", amount: 2100 }] },
  money: { leak: "US$ 7,600", year: "US$ 45,600", fixed: "US$ 30,800", now: "US$ 27,000", leaks: ["Closed after hours: US$ 2,100/mo", "<script>x</script>"] },
  package: "Full House", reportUrl: `${ORIGIN}/scan/?market=us#r=abc`, "cf-turnstile-response": "good-token", ...over,
});
const post = (body, ip = "1.2.3.4") => new Request(`${ORIGIN}/api/lead`, {
  method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": ip }, body: typeof body === "string" ? body : JSON.stringify(body),
});
const withTurnstile = (over = {}) => ({ DB, TURNSTILE_SECRET_KEY: SECRET, ...over });

const sent = [];
const fetched = [];
const verdicts = {
  "good-token": { success: true, action: "lead", hostname: "marvzstudio.com" },
  "bad-host": { success: true, action: "lead", hostname: "evil.example" },
  "local-host": { success: true, action: "lead", hostname: "localhost" },
  "preview-token": { success: true, action: "lead", hostname: "preview.example.com" },
  "bad-action": { success: true, action: "signup", hostname: "marvzstudio.com" },
  "co-uk": { success: true, action: "lead", hostname: "marvzstudio.co.uk" },
};
globalThis.fetch = async (url, init) => {
  const href = String(url);
  fetched.push(href);
  if (href.startsWith("https://challenges.cloudflare.com/turnstile/v0/siteverify")) {
    const params = new URLSearchParams(typeof init.body === "string" ? init.body : String(init.body));
    const token = params.get("response");
    if (token === "boom") throw new Error("network");
    if (token === "upstream") return new Response("nope", { status: 500 });
    if (params.get("secret") !== SECRET) return new Response(JSON.stringify({ success: false, "error-codes": ["invalid-input-secret"] }), { status: 200 });
    const verdict = verdicts[token] || { success: false, "error-codes": ["invalid-input-response"] };
    return new Response(JSON.stringify(verdict), { status: 200 });
  }
  if (href.startsWith("https://api.resend.com")) { sent.push(JSON.parse(init.body)); return new Response("{}", { status: 200 }); }
  if (href.startsWith("https://www.googleapis.com/pagespeedonline")) {
    return new Response(JSON.stringify({ lighthouseResult: { categories: { performance: { score: 0.37 } }, audits: { "largest-contentful-paint": { numericValue: 6234 } } } }), { status: 200 });
  }
  throw new Error("unexpected fetch " + href);
};

let n = 0;
const test = async (name, fn) => { await fn(); n++; console.log("ok -", name); };
const countLeads = () => sqlite.prepare("SELECT COUNT(*) AS c FROM leads").get().c;

await test("stores a valid lead without email settings", async () => {
  const r = await onRequestPost({ request: post(lead()), env: withTurnstile() });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true, stored: true, emailed: false });
  const row = sqlite.prepare("SELECT * FROM leads").get();
  assert.equal(row.email, "ana@example.com");
  assert.equal(row.qualified, 1);
  assert.equal(row.speed_score, 41);
  assert.equal(row.report_url, `${ORIGIN}/scan/?market=us#r=abc`);
  assert.equal(JSON.parse(row.answers).sector, "food");
  assert.equal(row.ip_hash.length, 64);
});

await test("works without a database and sends no email", async () => {
  sent.length = 0;
  const env = { TURNSTILE_SECRET_KEY: SECRET, RESEND_API_KEY: "k", LEAD_FROM: "Marvz <scan@marvzstudio.com>", LEAD_NOTIFY: "owner@example.com" };
  const r = await onRequestPost({ request: post(lead(), "2.2.2.2"), env });
  assert.deepEqual(await r.json(), { ok: true, stored: false, emailed: false });
  assert.equal(sent.length, 0);
});

await test("rejects bad email, bad JSON, huge bodies and oversized fields", async () => {
  assert.equal((await onRequestPost({ request: post(lead({ contact: { name: "A", email: "nope" } })), env: { DB } })).status, 422);
  assert.equal((await onRequestPost({ request: post("{not json"), env: { DB } })).status, 400);
  assert.equal((await onRequestPost({ request: post(lead({ source: "x".repeat(30000) })), env: { DB } })).status, 413);
  assert.equal((await onRequestPost({ request: post(lead({ contact: { name: "A".repeat(81), email: "ana@example.com" } })), env: withTurnstile() })).status, 422);
  assert.equal((await onRequestPost({ request: post(lead({ contact: { name: "Ana\nBcc", email: "ana@example.com" } })), env: withTurnstile() })).status, 422);
});

await test("honeypot answers ok and stores nothing", async () => {
  const before = countLeads();
  const r = await onRequestPost({ request: post(lead({ hp: "http://spam" })), env: { DB } });
  assert.equal((await r.json()).stored, false);
  assert.equal(countLeads(), before);
});

await test("refuses leads when the Turnstile secret is not configured", async () => {
  sent.length = 0;
  const before = countLeads();
  const env = { DB, RESEND_API_KEY: "k", LEAD_FROM: "Marvz <scan@marvzstudio.com>", LEAD_NOTIFY: "owner@example.com" };
  const r = await onRequestPost({ request: post(lead(), "3.3.3.3"), env });
  assert.equal(r.status, 503);
  assert.equal((await r.json()).error, "turnstile_unconfigured");
  assert.equal(countLeads(), before);
  assert.equal(sent.length, 0);
});

await test("rejects a bad Turnstile token, a bad host, a bad action and a siteverify outage", async () => {
  const before = countLeads();
  for (const token of ["nope", "bad-host", "bad-action", "boom", "upstream"]) {
    const r = await onRequestPost({ request: post(lead({ "cf-turnstile-response": token }), "3.3.3." + token.length), env: withTurnstile() });
    assert.equal(r.status, 403, token);
    assert.equal((await r.json()).error, "turnstile_failed");
  }
  assert.equal(countLeads(), before);
});

await test("ignores localhost in TURNSTILE_HOSTNAMES and accepts an extra hostname", async () => {
  const blocked = await onRequestPost({
    request: post(lead({ "cf-turnstile-response": "local-host" }), "3.3.4.1"),
    env: withTurnstile({ TURNSTILE_HOSTNAMES: "localhost, 127.0.0.1" }),
  });
  assert.equal(blocked.status, 403);
  const ok = await onRequestPost({
    request: post(lead({ "cf-turnstile-response": "preview-token", contact: { name: "Pia", business: "Preview", email: "pia@example.com", whatsapp: "", website: "" } }), "3.3.4.2"),
    env: withTurnstile({ TURNSTILE_HOSTNAMES: "preview.example.com" }),
  });
  assert.equal(ok.status, 200);
  const uk = await onRequestPost({
    request: post(lead({ "cf-turnstile-response": "co-uk", contact: { name: "Uma", business: "UK", email: "uma@example.com", whatsapp: "", website: "" } }), "3.3.4.3"),
    env: withTurnstile(),
  });
  assert.equal(uk.status, 200);
});

await test("limits one connection to 6 leads an hour", async () => {
  for (let i = 0; i < 6; i++) assert.equal((await onRequestPost({ request: post(lead(), "9.9.9.9"), env: withTurnstile() })).status, 200);
  assert.equal((await onRequestPost({ request: post(lead(), "9.9.9.9"), env: withTurnstile() })).status, 429);
  assert.equal((await onRequestPost({ request: post(lead(), "8.8.8.8"), env: withTurnstile() })).status, 200);
});

await test("stops accepting leads after the daily cap", async () => {
  const before = countLeads();
  const r = await onRequestPost({ request: post(lead(), "7.7.7.1"), env: withTurnstile({ LEAD_DAILY_CAP: String(before) }) });
  assert.equal(r.status, 429);
  assert.equal((await r.json()).error, "daily_cap");
  assert.equal(countLeads(), before);
});

await test("emails the visitor and the owner, escaped, only with same-site links", async () => {
  sent.length = 0;
  const env = withTurnstile({ RESEND_API_KEY: "k", LEAD_FROM: "Marvz <scan@marvzstudio.com>", LEAD_NOTIFY: "owner@example.com" });
  const body = lead({
    reportUrl: "https://evil.example/scan/",
    contact: { name: "Nia", business: "Nia Co", email: "nia@example.com", whatsapp: "+1 555", website: "https://nia.example" },
  });
  const r = await onRequestPost({ request: post(body, "5.5.5.5"), env });
  assert.equal((await r.json()).emailed, true);
  assert.equal(sent.length, 2);
  assert.deepEqual(sent[0].to, ["nia@example.com"]);
  assert.match(sent[0].subject, /US\$ 7,600/);
  assert.ok(!sent[0].html.includes("<script>"));
  assert.ok(!sent[0].html.includes("evil.example"));
  assert.deepEqual(sent[1].to, ["owner@example.com"]);
  assert.match(sent[1].subject, /Qualified lead/);
  assert.equal(sent[1].reply_to, "nia@example.com");
});

await test("sends a visitor at most one confirmation a day and still notifies the studio", async () => {
  sent.length = 0;
  const env = withTurnstile({ RESEND_API_KEY: "k", LEAD_FROM: "Marvz <scan@marvzstudio.com>", LEAD_NOTIFY: "owner@example.com", LEAD_VISITOR_EMAIL_PER_DAY: "1" });
  const body = lead({ contact: { name: "Bea", business: "Pan", email: "bea@example.com", whatsapp: "", website: "" } });
  const first = await onRequestPost({ request: post(body, "4.4.4.1"), env });
  assert.equal((await first.json()).emailed, true);
  assert.equal(sent.filter((m) => m.to[0] === "bea@example.com").length, 1);
  sent.length = 0;
  const second = await onRequestPost({ request: post(body, "4.4.4.2"), env });
  const j = await second.json();
  assert.equal(j.stored, true);
  assert.equal(j.emailed, false);
  assert.equal(sent.filter((m) => m.to[0] === "bea@example.com").length, 0);
  assert.equal(sent.filter((m) => m.to[0] === "owner@example.com").length, 1);
});

await test("LEAD_VISITOR_EMAIL_PER_DAY=0 never emails the visitor", async () => {
  sent.length = 0;
  const env = withTurnstile({ RESEND_API_KEY: "k", LEAD_FROM: "Marvz <scan@marvzstudio.com>", LEAD_NOTIFY: "owner@example.com", LEAD_VISITOR_EMAIL_PER_DAY: "0" });
  const body = lead({ contact: { name: "Cia", business: "Cia", email: "cia@example.com", whatsapp: "", website: "" } });
  const r = await onRequestPost({ request: post(body, "4.4.5.1"), env });
  assert.equal((await r.json()).emailed, false);
  assert.equal(sent.filter((m) => m.to[0] === "cia@example.com").length, 0);
  assert.equal(sent.filter((m) => m.to[0] === "owner@example.com").length, 1);
});

await test("does not email anyone when Turnstile fails", async () => {
  sent.length = 0;
  const before = countLeads();
  const env = withTurnstile({ RESEND_API_KEY: "k", LEAD_FROM: "Marvz <scan@marvzstudio.com>", LEAD_NOTIFY: "owner@example.com" });
  const r = await onRequestPost({ request: post(lead({ "cf-turnstile-response": "nope" }), "4.4.6.1"), env });
  assert.equal(r.status, 403);
  assert.equal(countLeads(), before);
  assert.equal(sent.length, 0);
});

await test("GET /api/lead returns only a public site key", async () => {
  const r = await leadGet({ env: { TURNSTILE_SITE_KEY: "0x4AAAAAAAA_testkey", TURNSTILE_SECRET_KEY: "super-secret" } });
  const j = await r.json();
  assert.equal(j.siteKey, "0x4AAAAAAAA_testkey");
  assert.equal(JSON.stringify(j).includes("super-secret"), false);
  const hidden = await leadGet({ env: { TURNSTILE_SITE_KEY: "not a key", TURNSTILE_SECRET_KEY: "super-secret" } });
  assert.equal((await hidden.json()).siteKey, null);
  assert.equal(JSON.stringify(await (await leadGet({ env: {} })).json()).includes("secret"), false);
});

await test("clean() keeps only known option values", async () => {
  const L = clean(lead({ qual: { budget: "a lot", authority: "me", timeline: "now" }, qualified: "yes", recommended: "mega" }), ORIGIN);
  assert.equal(L.budget, "");
  assert.equal(L.qualified, 0);
  assert.equal(L.recommended, "");
});

const speedReq = (url, ip, headers = {}) => new Request(`${ORIGIN}/api/speed?url=${encodeURIComponent(url)}`, {
  headers: { "cf-connecting-ip": ip, ...headers },
});

await test("speed: validates the address", async () => {
  assert.equal(checkUrl("javascript:alert(1)"), null);
  assert.equal(checkUrl("http://localhost:8080"), null);
  assert.equal(checkUrl("http://10.0.0.1"), null);
  assert.equal(checkUrl("https://user:pw@site.com"), null);
  assert.equal(checkUrl("https://cafesol.com/#x"), "https://cafesol.com/");
  const r = await onRequestGet({ request: new Request(`${ORIGIN}/api/speed?url=nope`), env: {} });
  assert.equal(r.status, 400);
});

await test("speed: refuses hostnames that are not on the allowlist and does not call Google", async () => {
  const before = fetched.length;
  const r = await onRequestGet({ request: speedReq("https://cafesol.com/", "6.1.1.1"), env: { DB, PSI_API_KEY: "psi-secret" } });
  assert.equal(r.status, 403);
  assert.equal((await r.json()).error, "forbidden");
  assert.equal(fetched.slice(before).some((u) => u.includes("pagespeedonline")), false);
  assert.equal(fetched.slice(before).some((u) => u.includes("psi-secret")), false);
});

await test("speed: returns score and LCP for an allowlisted host", async () => {
  const r = await onRequestGet({ request: speedReq("https://marvzstudio.com", "6.1.1.2"), env: { DB } });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { score: 37, lcp: 6.2 });
  const uk = await onRequestGet({ request: speedReq("https://www.marvzstudio.co.uk/scan/", "6.1.1.3"), env: { DB } });
  assert.equal(uk.status, 200);
});

await test("speed: allows an extra hostname from the environment, not a query token", async () => {
  const denied = await onRequestGet({
    request: new Request(`${ORIGIN}/api/speed?url=${encodeURIComponent("https://cafesol.com")}&token=speed-secret`, { headers: { "cf-connecting-ip": "6.1.1.4" } }),
    env: { DB, SPEED_TOKEN: "speed-secret" },
  });
  assert.equal(denied.status, 403);
  const allowed = await onRequestGet({
    request: speedReq("https://cafesol.com", "6.1.1.5"),
    env: { DB, SPEED_ALLOW_HOSTS: "cafesol.com, localhost" },
  });
  assert.equal(allowed.status, 200);
});

await test("speed: a bearer token allows a hostname outside the list", async () => {
  const bad = await onRequestGet({
    request: speedReq("https://other.example", "6.1.1.6", { authorization: "Bearer wrong" }),
    env: { DB, SPEED_TOKEN: "speed-secret" },
  });
  assert.equal(bad.status, 403);
  const ok = await onRequestGet({
    request: speedReq("https://other.example", "6.1.1.7", { authorization: "Bearer speed-secret" }),
    env: { DB, SPEED_TOKEN: "speed-secret" },
  });
  assert.equal(ok.status, 200);
});

await test("speed: limits one connection per hour", async () => {
  const env = { DB, SPEED_PER_HOUR: "2" };
  const hit = () => onRequestGet({ request: speedReq("https://marvzstudio.com/a", "6.6.6.6"), env });
  assert.equal((await hit()).status, 200);
  assert.equal((await hit()).status, 200);
  const limited = await hit();
  assert.equal(limited.status, 429);
  assert.equal((await limited.json()).error, "rate_limited");
  assert.equal((await onRequestGet({ request: speedReq("https://marvzstudio.com/a", "6.6.6.7"), env })).status, 200);
});

await test("speed: fails closed when the rate table cannot be written", async () => {
  const before = fetched.length;
  const broken = { prepare() { return { bind() { return this; }, async run() { throw new Error("no such table"); }, async first() { throw new Error("no such table"); } }; } };
  const r = await onRequestGet({ request: speedReq("https://marvzstudio.com", "6.6.6.8"), env: { DB: broken } });
  assert.equal(r.status, 503);
  assert.equal((await r.json()).error, "rate_unavailable");
  assert.equal(fetched.slice(before).some((u) => u.includes("pagespeedonline")), false);
});

console.log(`\n${n} passed`);
