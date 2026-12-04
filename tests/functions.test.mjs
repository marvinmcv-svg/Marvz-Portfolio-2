/* Tests the Pages Functions without Cloudflare: a D1 stand-in backed by Node's
   built-in SQLite runs the real migration and queries, and fetch is stubbed.
   Run: node tests/functions.test.mjs */
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { onRequestPost, clean } from "../functions/api/lead.js";
import { onRequestGet, checkUrl } from "../functions/api/speed.js";

const sqlite = new DatabaseSync(":memory:");
sqlite.exec(readFileSync(new URL("../migrations/0001_leads.sql", import.meta.url), "utf8"));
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
const lead = (over = {}) => ({
  lang: "en", market: "US", currency: "USD", headline: 5, source: "test", hp: "",
  contact: { name: "Ana", business: "Café Sol", email: "ana@example.com", whatsapp: "+1 555", website: "https://cafesol.com" },
  answers: { sector: "food", volume: 900, value: 30, site: "outdated", reply: "day", online: "phone", mid: "mid", maps: "few" },
  speed: { score: 41, lcp: 5.2 }, qual: { budget: "fullhouse", authority: "me", timeline: "now" }, qualified: true, recommended: "fullhouse",
  result: { revenue: 27000, leak: 7600, fixed: 30800, leaks: [{ id: "hours", amount: 2100 }] },
  money: { leak: "US$ 7,600", year: "US$ 45,600", fixed: "US$ 30,800", now: "US$ 27,000", leaks: ["Closed after hours: US$ 2,100/mo", "<script>x</script>"] },
  package: "Full House", reportUrl: `${ORIGIN}/scan/?market=us#r=abc`, ...over,
});
const post = (body, ip = "1.2.3.4") => new Request(`${ORIGIN}/api/lead`, {
  method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": ip }, body: typeof body === "string" ? body : JSON.stringify(body),
});

const sent = [];
globalThis.fetch = async (url, init) => {
  if (String(url).startsWith("https://api.resend.com")) { sent.push(JSON.parse(init.body)); return new Response("{}", { status: 200 }); }
  if (String(url).startsWith("https://www.googleapis.com/pagespeedonline")) {
    return new Response(JSON.stringify({ lighthouseResult: { categories: { performance: { score: 0.37 } }, audits: { "largest-contentful-paint": { numericValue: 6234 } } } }), { status: 200 });
  }
  throw new Error("unexpected fetch " + url);
};

let n = 0;
const test = async (name, fn) => { await fn(); n++; console.log("ok -", name); };

await test("stores a valid lead without email settings", async () => {
  const r = await onRequestPost({ request: post(lead()), env: { DB } });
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

await test("works without a database", async () => {
  const r = await onRequestPost({ request: post(lead()), env: {} });
  assert.deepEqual(await r.json(), { ok: true, stored: false, emailed: false });
});

await test("rejects bad email, bad JSON and huge bodies", async () => {
  assert.equal((await onRequestPost({ request: post(lead({ contact: { name: "A", email: "nope" } })), env: { DB } })).status, 422);
  assert.equal((await onRequestPost({ request: post("{not json"), env: { DB } })).status, 400);
  assert.equal((await onRequestPost({ request: post(lead({ source: "x".repeat(30000) })), env: { DB } })).status, 413);
});

await test("honeypot answers ok and stores nothing", async () => {
  const before = sqlite.prepare("SELECT COUNT(*) AS c FROM leads").get().c;
  const r = await onRequestPost({ request: post(lead({ hp: "http://spam" })), env: { DB } });
  assert.equal((await r.json()).stored, false);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS c FROM leads").get().c, before);
});

await test("limits one connection to 6 leads an hour", async () => {
  for (let i = 0; i < 6; i++) assert.equal((await onRequestPost({ request: post(lead(), "9.9.9.9"), env: { DB } })).status, 200);
  assert.equal((await onRequestPost({ request: post(lead(), "9.9.9.9"), env: { DB } })).status, 429);
  assert.equal((await onRequestPost({ request: post(lead(), "8.8.8.8"), env: { DB } })).status, 200);
});

await test("emails the visitor and the owner, escaped, only with same-site links", async () => {
  sent.length = 0;
  const env = { DB, RESEND_API_KEY: "k", LEAD_FROM: "Marvz <scan@marvzstudio.com>", LEAD_NOTIFY: "owner@example.com" };
  const r = await onRequestPost({ request: post(lead({ reportUrl: "https://evil.example/scan/" }), "5.5.5.5"), env });
  assert.equal((await r.json()).emailed, true);
  assert.equal(sent.length, 2);
  assert.deepEqual(sent[0].to, ["ana@example.com"]);
  assert.match(sent[0].subject, /US\$ 7,600/);
  assert.ok(!sent[0].html.includes("<script>"));
  assert.ok(!sent[0].html.includes("evil.example"));
  assert.deepEqual(sent[1].to, ["owner@example.com"]);
  assert.match(sent[1].subject, /Qualified lead/);
  assert.equal(sent[1].reply_to, "ana@example.com");
});

await test("clean() keeps only known option values", async () => {
  const L = clean(lead({ qual: { budget: "a lot", authority: "me", timeline: "now" }, qualified: "yes", recommended: "mega" }), ORIGIN);
  assert.equal(L.budget, "");
  assert.equal(L.qualified, 0);
  assert.equal(L.recommended, "");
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

await test("speed: returns score and LCP from PageSpeed", async () => {
  const r = await onRequestGet({ request: new Request(`${ORIGIN}/api/speed?url=${encodeURIComponent("https://cafesol.com")}`), env: {} });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { score: 37, lcp: 6.2 });
});

console.log(`\n${n} passed`);
