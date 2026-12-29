/* Admin page on desktop, tablet and phone: sign in, edit, preview, publish, expired sign-in, sign out.
   Starts its own server, which runs the real /api/admin functions with test logins, SQLite for D1
   and a pretend GitHub. Nothing leaves this machine.
     node tests/admin.e2e.js            # or one device: node tests/admin.e2e.js phone */
const { chromium, devices } = require("playwright");
const { DatabaseSync } = require("node:sqlite");
const http = require("http"), fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, ".."), SHOTS = __dirname + "/screenshots", PORT = 4188 + Math.max(0, ["desktop", "tablet", "phone", "small phone"].indexOf(process.argv[2])), BASE = `http://localhost:${PORT}`;
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const check = (d, name, ok, info = "") => { ok ? pass++ : fail++; console.log(`  ${ok ? "✓" : "✗"} [${d}] ${name}${info ? ` (${info})` : ""}`); };

const sqlite = new DatabaseSync(":memory:");
for (const f of ["0001_leads.sql", "0002_rate_limits.sql"]) sqlite.exec(fs.readFileSync(`${ROOT}/migrations/${f}`, "utf8"));
const DB = { prepare(sql) { const st = sqlite.prepare(sql.replace(/\?(\d+)/g, "?")); let a = []; return { bind(...x) { a = x; return this; }, async first() { return st.get(...a) ?? null; }, async run() { return st.run(...a); } }; } };
const env = { DB, ADMIN_USER: "test-user", ADMIN_PASSWORD: "test-pass", ADMIN_GITHUB_TOKEN: "test-gh-token" };

/* Pretend GitHub */
const A = "a".repeat(40), B = "b".repeat(40);
const files = {}; let published = null;
const resetGitHub = () => { for (const f of ["content.js", "projects/index.html"]) files[f] = fs.readFileSync(`${ROOT}/${f}`, "utf8"); published = null; };
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url), p = u.pathname.replace("/repos/marvinmcv-svg/marvz-portfolio-2", ""), ok = (d) => new Response(typeof d === "string" ? d : JSON.stringify(d));
  const raw = init.headers.accept.includes("raw"), body = init.body && JSON.parse(init.body);
  if (p === "") return ok({ default_branch: "live" });
  if (p.startsWith("/git/ref/")) return ok({ object: { sha: A } });
  if (p.startsWith("/contents/")) { const f = p.slice(10); return ok(raw ? files[f] : { sha: B }); }
  if (p === "/git/blobs") return ok({ sha: B });
  if (p === "/git/trees") { published = { tree: body.tree }; return ok({ sha: B }); }
  if (p.startsWith("/git/trees/")) return ok({ tree: fs.readdirSync(`${ROOT}/assets/work`).map((f) => ({ type: "blob", path: `assets/work/${f}`, sha: B })) });
  if (p === "/git/commits") { published.message = body.message; return ok({ sha: B, html_url: "https://github.com/" }); }
  if (p.startsWith("/git/commits/")) return ok({ tree: { sha: A } });
  if (p.startsWith("/git/refs/")) { published.live = true; files["content.js"] = published.tree.find((t) => t.path === "content.js").content; return ok({}); }
  return new Response("{}", { status: 404 });
};

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".webp": "image/webp" };
async function serve(req, res) {
  const url = new URL(req.url, BASE);
  if (url.pathname.startsWith("/api/admin/")) {
    const chunks = []; for await (const c of req) chunks.push(c);
    const request = new Request(url, { method: req.method, headers: req.headers, body: chunks.length ? Buffer.concat(chunks) : undefined });
    const mod = url.pathname === "/api/admin/session" ? await import("../functions/api/admin/session.js") : await import("../functions/api/admin/gh/[[path]].js");
    const fn = mod.onRequest || mod[`onRequest${req.method[0]}${req.method.slice(1).toLowerCase()}`];
    const r = await fn({ request, env });
    res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer())); return;
  }
  let f = path.join(ROOT, decodeURIComponent(url.pathname)); if (f.endsWith("/")) f += "index.html";
  if (url.pathname === "/content.js") { res.writeHead(200, { "content-type": "text/javascript" }); res.end(files["content.js"]); return; }
  fs.readFile(f, (e, d) => { res.writeHead(e ? 404 : 200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); res.end(d); });
}

const DEVICES = [["desktop", { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }], ["tablet", { viewport: { width: 820, height: 1180 } }], ["phone", devices["iPhone 13"]], ["small phone", { viewport: { width: 320, height: 640 } }]];

async function run(browser, d, opts) {
  resetGitHub();
  const ctx = await browser.newContext(opts), page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(8000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (x) => x.accept());
  const shot = (n) => page.screenshot({ path: `${SHOTS}/admin-${d.replace(" ", "-")}-${n}.png` });
  const fits = async (n) => check(d, `${n}: nothing runs off the side`, ...(await page.evaluate(() => {
    const over = [...document.querySelectorAll("button, input, textarea, h1, h2, p, img")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && !e.closest(".tabs") && (r.right > innerWidth + 1 || r.left < -1); });
    return over.map((e) => e.id || e.name || e.className || e.tagName).join(", ") || (document.documentElement.scrollWidth > innerWidth ? "page" : "");
  }).then((x) => [!x, x])));
  const signIn = async (password) => { await page.fill("#user", env.ADMIN_USER); await page.fill("#password", password); await page.click("#loginBtn"); };

  await page.goto(`${BASE}/admin/`, { waitUntil: "networkidle" });
  check(d, "sign-in shows first, editor hidden", await page.isVisible("#loginForm") && !(await page.isVisible("#app")));
  await shot("login"); await fits("sign-in");
  await signIn("wrong"); await page.waitForFunction(() => document.querySelector("#loginError").textContent);
  check(d, "wrong password refused", /don't match/.test(await page.textContent("#loginError")) && !(await page.isVisible("#app")));
  await signIn(env.ADMIN_PASSWORD); await page.waitForSelector("#app:not([hidden])");
  const count = JSON.parse(files["content.js"].split("window.MARVZ_CONTENT =")[1].trim().replace(/;$/, "")).projects.length;
  check(d, "every project is listed", (await page.locator("#projectList li[data-id]").count()) === count, String(count));
  check(d, "no password or token kept in the page's storage", await page.evaluate(() => !/test-(pass|gh)/.test(JSON.stringify({ ...localStorage, ...sessionStorage }) + document.cookie)));
  await page.waitForLoadState("networkidle"); await shot("projects"); await fits("list");

  await page.locator("#projectList li[data-id]").first().click();
  await page.fill('[name="tagline"]', "Edited by the test");
  await page.waitForTimeout(300); await shot("edit"); await fits("editor");
  check(d, "publish turns on after an edit", await page.isEnabled("#publishBtn"));
  await page.setInputFiles("#shotFile", `${ROOT}/assets/marvin-photo.webp`);
  await page.waitForFunction(() => /not published yet/.test(document.querySelector("#shotState").textContent));

  const [preview] = await Promise.all([ctx.waitForEvent("page"), page.click("#previewBtn")]);
  await preview.waitForLoadState();
  check(d, "preview shows the draft on /projects/", new URL(preview.url()).pathname === "/projects/" && await preview.evaluate(() => JSON.parse(localStorage.getItem("marvz-admin-preview")).projects.some((p) => p.tagline === "Edited by the test")));
  await preview.close();

  for (const t of ["settings", "ticker", "json"]) { await page.click(`[data-tab="${t}"]`); await page.waitForTimeout(100); await shot(t); await fits(t); }

  // The sign-in expires mid-edit: sign in again and nothing is lost.
  await ctx.clearCookies();
  await page.click("#publishBtn"); await shot("publish"); await fits("publish dialog"); await page.click("#confirmPublish");
  await page.waitForSelector("#login:not([hidden])");
  check(d, "expired sign-in asks again", /still here/.test(await page.textContent("#loginError")) && !published);
  await signIn(env.ADMIN_PASSWORD); await page.waitForSelector("#app:not([hidden])");
  await page.click("#publishBtn");
  check(d, "edit and new image survived", (await page.locator("#changeList li").count()) === 2);
  await page.fill("#commitMsg", "Test change"); await page.click("#confirmPublish");
  await page.waitForFunction(() => /Live now/.test(document.querySelector("#toast").textContent), null, { timeout: 20000 });
  check(d, "published one commit with the edit, SEO page and 3 images", published?.live && published.message === "Test change" && published.tree.length === 5 && published.tree.some((t) => /Edited by the test/.test(t.content || "")));

  await page.reload({ waitUntil: "networkidle" });
  check(d, "stays signed in after a reload", await page.isVisible("#app"));
  await Promise.all([page.waitForEvent("load"), page.click("#signOut")]);
  await page.waitForSelector("#login:not([hidden])");
  check(d, "sign out", !(await page.isVisible("#app")));
  check(d, "no script errors", !errors.length, errors.join("; "));
  await ctx.close();
}

(async () => {
  resetGitHub();
  const server = http.createServer(serve).listen(PORT), browser = await chromium.launch();
  try { for (const [d, o] of DEVICES) if (!process.argv[2] || process.argv[2] === d) await run(browser, d, o); }
  catch (e) { fail++; console.error(e.stack.split("\n").slice(0, 6).join("\n")); }
  await browser.close(); server.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
