/* End-to-end check of the loading film on the home page.
 *
 *   python3 -m http.server 4173 &        # from the repo root
 *   node tests/intro.e2e.js              # or BASE_URL=https://marvzstudio.com node tests/intro.e2e.js
 *
 * First visit plays the whole film and then gets out of the way, a later visit plays the short
 * cut, the same visit plays nothing, and every way of skipping works. Section links and reduced
 * motion never see it, and a broken film never blocks the page. Exits non-zero if a check fails.
 */
const { chromium, devices } = require("playwright");
const path = require("path");
const fs = require("fs");

const BASE = (process.env.BASE_URL || "http://localhost:4173").replace(/\/$/, "");
const SHOTS = path.join(__dirname, "screenshots", "intro");
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const check = (dev, name, ok, detail = "") => { ok ? pass++ : fail++; console.log(`${ok ? "  ✓" : "  ✗"} [${dev}] ${name}${detail ? ` (${detail})` : ""}`); };
const covered = (page) => page.evaluate(() => document.documentElement.classList.contains("intro-on"));
const gone = (page, timeout = 25000) => page.waitForFunction(() => !document.getElementById("intro") && !document.documentElement.classList.contains("intro-on"), null, { timeout }).then(() => true, () => false);

(async () => {
  const browser = await chromium.launch();
  for (const [dev, opts] of [["desktop", { viewport: { width: 1440, height: 900 } }], ["iphone", devices["iPhone 13"]]]) {
    console.log(`\n${dev}`);
    const ctx = await browser.newContext({ ...opts });
    let page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
    check(dev, "first visit: the film covers the page", await covered(page));
    check(dev, "first visit: skip button is there", await page.locator(".intro__skip").isVisible());
    await page.waitForTimeout(3000);
    await page.screenshot({ path: path.join(SHOTS, `${dev}-playing.png`) });
    const t0 = Date.now();
    check(dev, "first visit: ends by itself", await gone(page), `${((Date.now() - t0) / 1000 + 3).toFixed(1)} s`);
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(SHOTS, `${dev}-after.png`) });
    check(dev, "after: page scrolls", await page.evaluate(async () => { window.scrollTo(0, 600); await new Promise((r) => setTimeout(r, 400)); return scrollY > 100; }));
    check(dev, "after: squishy Marvin is awake", await page.evaluate(() => document.querySelector("#toon").width > 50));
    await page.reload({ waitUntil: "domcontentloaded" });
    check(dev, "same visit: no film", !(await covered(page)));
    check(dev, "no script errors", errors.length === 0, errors.join(" | "));

    // A new tab is a new visit for sessionStorage.
    page = await ctx.newPage();
    await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
    check(dev, "later visit: short cut", await page.evaluate(() => document.documentElement.classList.contains("intro-short")));
    const t1 = Date.now();
    check(dev, "later visit: ends by itself", await gone(page), `${((Date.now() - t1) / 1000).toFixed(1)} s`);

    const skips = { button: (p) => p.locator(".intro__skip").click(), Escape: (p) => p.keyboard.press("Escape"), ...(opts.isMobile ? {} : { wheel: (p) => p.mouse.wheel(0, 200) }) };
    for (const [how, act] of Object.entries(skips)) {
      await page.goto(BASE + "/?intro", { waitUntil: "load" });
      await page.waitForTimeout(900);
      const on = await covered(page);
      await act(page);
      check(dev, `skip with ${how}`, on && (await gone(page, 4000)));
    }
    await ctx.close();

    const link = await (await browser.newContext({ ...opts })).newPage();
    await link.goto(BASE + "/#quote", { waitUntil: "domcontentloaded" });
    check(dev, "link to a section: no film", !(await covered(link)));
    const calm = await (await browser.newContext({ ...opts, reducedMotion: "reduce" })).newPage();
    await calm.goto(BASE + "/", { waitUntil: "domcontentloaded" });
    check(dev, "reduced motion: no film", !(await covered(calm)));
    const broken = await (await browser.newContext({ ...opts })).newPage();
    await broken.route(/assets\/intro\//, (r) => r.abort());
    await broken.goto(BASE + "/", { waitUntil: "domcontentloaded" });
    await broken.waitForTimeout(4600);
    check(dev, "film fails to load: page still opens", !(await covered(broken)));
  }
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
