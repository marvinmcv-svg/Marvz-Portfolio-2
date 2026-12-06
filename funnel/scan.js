/* ==========================================================================
   Marvz Studio · Revenue Leak Scan (/scan/)
   1. A few one-tap questions (plus an optional real mobile speed test).
   2. The headline number for free: what the website may be leaking a month.
   3. Contact + 3 qualifying questions unlock the full breakdown (saved by /api/lead).
   4. Results: now vs fixed, every leak with its fix, then
        qualified  → priority offer: recommended package + claim a spot on WhatsApp
        otherwise  → free fixes for this week, a share link, and a soft offer.
   A report link (#r=…) carries only the answers, never contact details.
   Settings are in funnel/config.js; prices come from funnel/prices.js.
   ========================================================================== */
(function () {
  const X = window.MARVZ_FN;
  const { FN, PR, lang, mkt, M, money, round2, pkgPrice, pkgName, wa, esc, track } = X;
  const T = FN.SCAN[lang];
  const SRC = FN.SOURCES;
  const $ = (s, r = document) => r.querySelector(s);
  const app = $("#scanApp"), intro = $("#scanIntro");
  const KEY = "marvz-scan";
  const params = new URLSearchParams(location.search);
  const source = (params.get("from") || "direct").slice(0, 40);

  // ---------- Headline (split test: ?h=1…5, otherwise the winner) ----------
  const hv = (() => {
    const q = Number(params.get("h"));
    if (FN.HEADLINES.variants[q]) { try { localStorage.setItem("marvz-h", q); } catch (e) {} return q; }
    try { const s = Number(localStorage.getItem("marvz-h")); if (FN.HEADLINES.variants[s]) return s; } catch (e) {}
    return FN.HEADLINES.winner;
  })();
  $("#scanH1").innerHTML = FN.HEADLINES.variants[hv][lang];

  // ---------- State ----------
  const S = { i: 0, a: {}, speed: null, contact: null, qual: null, saved: null, shared: false };
  let leadWidgetId = null;
  let turnstileGen = 0;
  let turnstileReady = Promise.resolve();
  let turnstileScript = null;
  const sector = () => FN.SECTORS.find((s) => s.id === S.a.sector) || FN.SECTORS[0];
  const unit = (n) => sector()[lang][n === 1 ? 2 : 1];
  const hasSite = () => ["outdated", "slow", "modern"].includes(S.a.site);
  function save() { try { sessionStorage.setItem(KEY, JSON.stringify({ a: S.a, speed: S.speed, i: S.i })); } catch (e) {} }

  const opts = (k) => Object.entries(T.a[k]).map(([id, [h, p]]) => ({ id, h, p }));
  const STEPS = [
    { id: "sector", q: () => T.q.sector, opts: () => FN.SECTORS.map((s) => ({ id: s.id, h: s[lang][0], p: "" })) },
    { id: "volume", q: () => T.q.volume(unit(2)), hint: () => T.q.volumeHint, num: true },
    { id: "value", q: () => T.q.value(unit(1)), hint: () => T.q.valueHint, num: true, money: true },
    { id: "site", q: () => T.q.site, opts: () => opts("site") },
    { id: "url", q: () => T.q.url, hint: () => T.q.urlHint, url: true, optional: true, when: hasSite },
    { id: "reply", q: () => T.q.reply, opts: () => opts("reply") },
    { id: "online", q: () => T.q.online, opts: () => opts("online") },
    { id: "mid", q: () => T.q.mid, opts: () => opts("mid") },
    { id: "maps", q: () => T.q.maps, opts: () => opts("maps") },
  ];
  const steps = () => STEPS.filter((s) => !s.when || s.when());
  const counted = () => steps().filter((s) => !s.optional);

  // ---------- The model ----------
  function compute(a, speed) {
    const sec = FN.SECTORS.find((s) => s.id === a.sector) || FN.SECTORS[0], L = FN.LEAKS;
    const R = Math.max(0, Number(a.volume) || 0) * Math.max(0, Number(a.value) || 0);
    let pSite = L.site.byAnswer[a.site] || 0;
    if (speed && typeof speed.score === "number" && ["outdated", "slow", "modern"].includes(a.site)) pSite = L.site.byScore.find(([min]) => speed.score >= min)[1];
    const p = {
      site: pSite,
      reply: L.reply.byAnswer[a.reply] || 0,
      hours: (L.hours.byAnswer[a.online] || 0) * sec.after,
      maps: L.maps.byAnswer[a.maps] || 0,
    };
    const combined = 1 - Object.values(p).reduce((k, v) => k * (1 - v), 1);
    const sumP = Object.values(p).reduce((t, v) => t + v, 0) || 1;
    const lostMain = R * combined;
    const feesPaid = R * (L.fees.byAnswer[a.mid] || 0) * sec.fee;
    const leaks = Object.entries(p).map(([id, v]) => ({ id, amount: lostMain * (v / sumP) }));
    leaks.push({ id: "fees", amount: feesPaid * L.fees.recoverable, paid: feesPaid });
    leaks.sort((x, y) => y.amount - x.amount);
    const total = leaks.reduce((t, l) => t + l.amount, 0);
    const gain = total * FN.MODEL.fixShare;
    // Recommendation: Flagship for big revenue, Full House when bookings/orders/payments are the gap, else Presence.
    let rec = "presence";
    if (R / M.f >= FN.MODEL.flagshipUsd) rec = "flagship";
    else if (a.online !== "online" || (a.mid && a.mid !== "none")) rec = "fullhouse";
    return { R, total, gain, fixed: R + gain, leaks, rec, feesPaid };
  }
  function fitBudget(rec, budget) {
    const order = ["presence", "fullhouse", "flagship"], bi = order.indexOf(budget);
    return bi >= 0 && bi < order.indexOf(rec) ? budget : rec;
  }
  const isQualified = (q) => FN.QUALIFY.budget.indexOf(q.budget) >= FN.QUALIFY.minBudget && FN.QUALIFY.okAuthority.includes(q.authority) && FN.QUALIFY.okTimeline.includes(q.timeline);

  // ---------- Report link (answers only, no contact details) ----------
  const b64 = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const unb64 = (s) => decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/"))));
  function reportUrl() {
    const keep = (({ sector, volume, value, site, reply, online, mid, maps }) => ({ sector, volume, value, site, reply, online, mid, maps }))(S.a);
    return `${location.origin}${location.pathname}?market=${mkt.toLowerCase()}#r=${b64(JSON.stringify({ a: keep, s: S.speed && { score: S.speed.score, lcp: S.speed.lcp } }))}`;
  }

  // ---------- Rendering: questions ----------
  function show(html) {
    intro.hidden = true;
    app.hidden = false;
    app.innerHTML = `<div class="fx-in">${html}</div>`;
    window.scrollTo(0, 0);
  }
  function renderStep() {
    const list = steps();
    if (S.i >= list.length) return renderCalc();
    const st = list[S.i], n = counted().length, idx = counted().indexOf(st);
    const pct = Math.round((list.slice(0, S.i).filter((s) => !s.optional).length / n) * 100);
    let body = "";
    if (st.opts) {
      body = `<div class="scan__opts" role="group" aria-label="${esc(st.q())}">${st.opts().map((o) => `<button type="button" class="scan__opt" data-pick="${o.id}" aria-pressed="${S.a[st.id] === o.id}"><strong>${esc(o.h)}</strong>${o.p ? `<span>${esc(o.p)}</span>` : ""}</button>`).join("")}</div>`;
    } else if (st.num) {
      const sec = sector();
      if (S.a[st.id] == null) S.a[st.id] = st.money ? round2(sec.value * M.f) : sec.volume;
      const sym = M.sym.trim();
      body = `<div class="scan__field"><label for="scanNum">${esc(st.hint())}</label>
        ${st.money ? `<div class="scan__money" style="--sym:${sym.length + 1}ch"><span>${esc(sym)}</span>` : "<div>"}
        <input class="scan__input" id="scanNum" type="number" inputmode="numeric" min="0" step="1" value="${S.a[st.id]}"></div>
        <p class="scan__err" id="scanErr" hidden>${esc(T.errReq)}</p></div>`;
    } else if (st.url) {
      const sp = S.speed;
      body = `<div class="scan__field" style="max-width:none"><label for="scanUrl">${esc(st.hint())}</label>
        <div class="scan__row"><input class="scan__input" id="scanUrl" type="url" inputmode="url" autocomplete="url" placeholder="yourbusiness.com" value="${esc(S.a.url || "")}">
        <button class="btn btn--line" type="button" id="scanSpeed">${esc(T.speedRun)}</button></div>
        <div id="scanSpeedOut">${sp ? speedHtml(sp) : ""}</div></div>`;
    }
    show(`
      <div class="scan__progress" aria-hidden="true"><i style="width:${pct}%"></i></div>
      <p class="mono scan__step">${st.optional ? T.optional : T.step(idx + 1, n)}</p>
      <h2 class="scan__q" tabindex="-1" id="scanQ">${esc(st.q())}</h2>
      ${body}
      <div class="scan__nav">
        <button class="link mono" type="button" id="scanBack">${T.back}</button>
        ${st.opts ? "" : `<button class="btn btn--red" type="button" id="scanNext">${st.optional && !S.speed ? T.skip + " →" : T.next}</button>`}
      </div>`);
    $("#scanQ").focus({ preventScroll: true });
    if (st.num) { const inp = $("#scanNum"); inp.select(); inp.addEventListener("keydown", (e) => { if (e.key === "Enter") next(); }); }
    if (st.url) {
      const inp = $("#scanUrl");
      inp.addEventListener("keydown", (e) => { if (e.key === "Enter") runSpeed(); });
      inp.addEventListener("input", () => { S.a.url = inp.value.trim(); });
      $("#scanSpeed").addEventListener("click", runSpeed);
    }
    track("Scan Step", { step: st.id });
  }
  function next() {
    const st = steps()[S.i];
    if (st.num) {
      const v = Number($("#scanNum").value);
      if (!(v > 0)) { $("#scanErr").hidden = false; return; }
      S.a[st.id] = Math.round(v);
    }
    S.i++;
    save();
    renderStep();
  }
  function back() {
    if (S.i === 0) { app.hidden = true; intro.hidden = false; return; }
    S.i--;
    renderStep();
  }
  app.addEventListener("click", (e) => {
    const pick = e.target.closest("[data-pick]");
    if (pick) {
      const st = steps()[S.i];
      if (st.id === "sector" && S.a.sector !== pick.dataset.pick) { delete S.a.volume; delete S.a.value; }
      S.a[st.id] = pick.dataset.pick;
      if (st.id === "site" && !hasSite()) { S.speed = null; delete S.a.url; }
      pick.setAttribute("aria-pressed", "true");
      setTimeout(next, 160);
      return;
    }
    if (e.target.closest("#scanNext")) return next();
    if (e.target.closest("#scanBack")) return back();
  });

  // ---------- Speed test (Pages Function, falling back to Google's API from the browser) ----------
  function normUrl(v) {
    v = (v || "").trim();
    if (!v) return null;
    if (!/^https?:\/\//i.test(v)) v = "https://" + v;
    try { const u = new URL(v); return /\./.test(u.hostname) ? u.href : null; } catch (e) { return null; }
  }
  const speedHtml = (sp) => `<div class="scan__speed${sp.score < 50 ? " is-bad" : ""}"><b>${esc(T.speedScore(sp.score))}</b>${sp.lcp ? `<br>${esc(T.speedLcp(sp.lcp.toFixed(1)))}` : ""}</div>`;
  async function fetchJson(url, ms) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
    try { const r = await fetch(url, { signal: ctl.signal }); if (!r.ok) throw new Error(r.status); return await r.json(); } finally { clearTimeout(t); }
  }
  function parsePsi(j) {
    const lr = j && j.lighthouseResult;
    if (!lr) throw new Error("no result");
    const score = Math.round((lr.categories.performance.score || 0) * 100);
    const lcpA = lr.audits && lr.audits["largest-contentful-paint"];
    return { score, lcp: lcpA ? lcpA.numericValue / 1000 : null };
  }
  let speedBusy = false;
  async function runSpeed() {
    if (speedBusy) return;
    const out = $("#scanSpeedOut"), url = normUrl($("#scanUrl").value);
    if (!url) { out.innerHTML = `<p class="scan__err">${esc(T.speedBad)}</p>`; return; }
    S.a.url = url;
    speedBusy = true;
    $("#scanSpeed").disabled = true;
    out.innerHTML = `<p class="scan__status">${esc(T.speedRunning)}</p>`;
    track("Scan Speed Test", {});
    let sp = null;
    try {
      const j = await fetchJson(`/api/speed?url=${encodeURIComponent(url)}`, 60000);
      if (typeof j.score === "number") sp = { score: j.score, lcp: j.lcp };
    } catch (e) {}
    if (!sp) {
      try { sp = parsePsi(await fetchJson(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?strategy=mobile&category=performance&url=${encodeURIComponent(url)}`, 60000)); } catch (e) {}
    }
    speedBusy = false;
    if (!$("#scanSpeedOut")) return; // the visitor moved on
    $("#scanSpeed").disabled = false;
    if (sp) {
      S.speed = sp;
      save();
      out.innerHTML = speedHtml(sp);
      const nb = $("#scanNext"); if (nb) nb.textContent = T.next;
    } else out.innerHTML = `<p class="scan__status">${esc(T.speedFail)}</p>`;
  }

  // ---------- Hook + gate ----------
  function renderCalc() {
    show(`<div class="scan__calc"><i></i>${esc(T.calc)}</div>`);
    setTimeout(renderHook, 900);
  }
  function renderHook() {
    const r = compute(S.a, S.speed);
    const pp = { presence: money(pkgPrice("presence")), fullhouse: money(pkgPrice("fullhouse")), flagship: money(pkgPrice("flagship")) };
    const sel = (name, label, o) => `<div class="scan__field"><label for="g_${name}">${esc(label)}</label>
      <select id="g_${name}" name="${name}" required><option value="">${esc(T.choose)}</option>${Object.entries(o).map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join("")}</select></div>`;
    show(`
      <div class="scan__hook">
        <p class="mono case__eyebrow"><span class="dot"></span>${esc(T.hookEyebrow)}</p>
        <h2>${T.hook(money(r.total))}</h2>
        <p>${esc(T.hookYear(money(r.total * 12)))}</p>
      </div>
      <form class="scan__gate" id="scanGate" novalidate>
        <h3>${esc(T.gateTitle)}</h3>
        <p>${esc(T.gateSub)}</p>
        <div class="scan__grid">
          <div class="scan__field"><label for="g_name">${esc(T.f.name)}</label><input class="scan__input" id="g_name" name="name" autocomplete="name" required maxlength="80"></div>
          <div class="scan__field"><label for="g_business">${esc(T.f.business)}</label><input class="scan__input" id="g_business" name="business" autocomplete="organization" maxlength="120"></div>
          <div class="scan__field"><label for="g_email">${esc(T.f.email)}</label><input class="scan__input" id="g_email" name="email" type="email" autocomplete="email" required maxlength="160"></div>
          <div class="scan__field"><label for="g_whatsapp">${esc(T.f.whatsapp)}</label><input class="scan__input" id="g_whatsapp" name="whatsapp" type="tel" autocomplete="tel" maxlength="40"></div>
          <div class="scan__wide">${sel("budget", T.qual.budget, T.qual.budgetOpts(pp))}</div>
          ${sel("authority", T.qual.authority, T.qual.authorityOpts)}
          ${sel("timeline", T.qual.timeline, T.qual.timelineOpts)}
        </div>
        <div class="scan__hp" aria-hidden="true"><label>Company website<input name="company_site" tabindex="-1" autocomplete="off"></label></div>
        <div class="scan__turnstile" id="scanTurnstile"></div>
        <p class="scan__err" id="gErr" hidden></p>
        <button class="btn btn--red scan__submit" type="submit">${esc(T.gateBtn)}</button>
        <p class="fx-note">${esc(T.gateNote)}</p>
        <button class="link mono scan__again" type="button" id="scanBack2">${T.back}</button>
      </form>`);
    $("#scanBack2").addEventListener("click", () => { S.i = steps().length - 1; renderStep(); });
    $("#scanGate").addEventListener("submit", submitGate);
    turnstileReady = prepareTurnstile($("#scanTurnstile"));
    track("Scan Hook", { leak: Math.round(r.total / M.f) });
  }

  function loadTurnstileScript() {
    if (window.turnstile) return Promise.resolve();
    if (turnstileScript) return turnstileScript;
    turnstileScript = new Promise((resolve, reject) => {
      window.__marvzTurnstileLoaded = () => resolve();
      const s = document.createElement("script");
      s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=__marvzTurnstileLoaded";
      s.async = true;
      s.onerror = () => reject(new Error("turnstile"));
      document.head.appendChild(s);
    });
    return turnstileScript;
  }

  // The site key is public. The secret stays on the server. No key means no widget.
  async function prepareTurnstile(el) {
    const gen = ++turnstileGen;
    leadWidgetId = null;
    if (!el) return;
    let cfg = null;
    try {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 5000);
      const res = await fetch("/api/lead", { signal: ctl.signal });
      clearTimeout(t);
      if (res.ok) cfg = await res.json();
    } catch (e) { cfg = null; }
    if (gen !== turnstileGen || !el.isConnected) return;
    const siteKey = cfg && typeof cfg.siteKey === "string" ? cfg.siteKey : "";
    if (!/^[0-9A-Za-z_-]{10,128}$/.test(siteKey)) return;
    try {
      await loadTurnstileScript();
      if (gen !== turnstileGen || !el.isConnected || !window.turnstile) return;
      leadWidgetId = window.turnstile.render(el, { sitekey: siteKey, action: "lead", theme: "dark" });
    } catch (e) { leadWidgetId = null; }
  }

  async function submitGate(e) {
    e.preventDefault();
    const f = e.target, v = (n) => (f.elements[n].value || "").trim(), err = $("#gErr");
    const miss = ["name", "email", "budget", "authority", "timeline"].find((n) => !v(n));
    if (miss) { err.textContent = T.errReq; err.hidden = false; f.elements[miss].focus(); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v("email"))) { err.textContent = T.errEmail; err.hidden = false; f.elements.email.focus(); return; }
    S.contact = { name: v("name"), business: v("business"), email: v("email"), whatsapp: v("whatsapp"), website: S.a.url || "" };
    S.qual = { budget: v("budget"), authority: v("authority"), timeline: v("timeline") };
    const btn = f.querySelector("[type=submit]");
    btn.disabled = true;
    await turnstileReady;
    if (leadWidgetId != null && window.turnstile) {
      const token = window.turnstile.getResponse(leadWidgetId) || "";
      if (!token) {
        err.textContent = T.errBot || T.errReq;
        err.hidden = false;
        btn.disabled = false;
        return;
      }
    }
    const r = compute(S.a, S.speed), qualified = isQualified(S.qual), rec = qualified ? fitBudget(r.rec, S.qual.budget) : r.rec;
    const payload = {
      lang, market: mkt, currency: M.cur, headline: hv, source, hp: v("company_site"),
      contact: S.contact, answers: S.a, speed: S.speed, qual: S.qual, qualified, recommended: rec,
      result: { revenue: Math.round(r.R), leak: Math.round(r.total), fixed: Math.round(r.fixed), leaks: r.leaks.map((l) => ({ id: l.id, name: T.leakNames[l.id][0], amount: Math.round(l.amount) })) },
      money: { leak: money(r.total), year: money(r.gain * 12), fixed: money(r.fixed), now: money(r.R), leaks: r.leaks.filter((l) => l.amount > 0).map((l) => `${T.leakNames[l.id][0]}: ${money(l.amount)}${T.perMonth}`) },
      package: pkgName(rec), reportUrl: reportUrl(),
    };
    if (leadWidgetId != null && window.turnstile) payload["cf-turnstile-response"] = window.turnstile.getResponse(leadWidgetId) || "";
    const sent = await sendLead(payload);
    // Stay on the form when the visitor can fix it: invalid input, or a failed check
    // while the widget is actually on the page. A missing widget still shows the report.
    const stay = sent && (sent.status === 422 || (leadWidgetId != null && (sent.status === 403 || sent.status === 429)));
    if (stay) {
      err.textContent = sent.status === 429 ? (T.errRate || T.errReq) : sent.status === 422 ? T.errReq : (T.errBot || T.errReq);
      err.hidden = false;
      btn.disabled = false;
      if (sent.status !== 422 && window.turnstile && leadWidgetId != null) {
        try { window.turnstile.reset(leadWidgetId); } catch (e) {}
      }
      return;
    }
    S.saved = sent && sent.ok && sent.data && sent.data.ok ? sent.data : null;
    track("Scan Lead", { qualified, rec, saved: !!(S.saved && S.saved.stored) });
    renderResults({ qualified, rec });
  }
  async function sendLead(payload) {
    try {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 10000);
      const res = await fetch("/api/lead", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload), signal: ctl.signal });
      clearTimeout(t);
      const data = await res.json().catch(() => null);
      return { ok: res.ok, status: res.status, data };
    } catch (e) { return null; }
  }

  // ---------- Results ----------
  function renderResults({ qualified, rec }) {
    const r = compute(S.a, S.speed);
    const max = Math.max(1, ...r.leaks.map((l) => l.amount));
    const svcHref = (id) => `/services/${lang === "es" ? "es/" : ""}#${id}`;
    const leakRow = (l) => {
      const [h, p] = T.leakNames[l.id], svc = FN.SERVICES.find((s) => s.id === FN.LEAKS[l.id].service);
      const zero = l.amount < 1;
      return `<li class="scan__leak${zero ? " is-zero" : ""}"><strong>${esc(h)}</strong><span class="amt">${zero ? "—" : money(l.amount) + T.perMonth}</span>
        <p>${esc(zero ? T.noLeak : p)}</p>
        <div class="bar" aria-hidden="true"><i style="width:${Math.round((l.amount / max) * 100)}%"></i></div>
        ${zero ? "" : `<a class="link mono" href="${svcHref(svc.id)}">${esc(T.fixWith)}: ${esc(svc[lang].name)} →</a>`}</li>`;
    };
    const biz = S.contact && S.contact.business;
    const top = r.leaks.filter((l) => l.amount > 0).slice(0, 2).map((l) => T.leakNames[l.id][0]);
    const waLines = (ask) => [
      T.waHead, null,
      biz ? `🏷️ *${T.waBiz}:* ${biz} (${sector()[lang][0]})` : `🏷️ ${sector()[lang][0]}`,
      `💸 *${T.waLeak}:* ${money(r.total)}${T.perMonth}`,
      top.length ? `🔎 *${T.waTop}:* ${top.join(", ")}` : false,
      `📦 *${T.waRec}:* ${pkgName(rec)}`,
      S.qual ? `💰 *${T.waBudget}:* ${T.qual.budgetOpts({ presence: money(pkgPrice("presence")), fullhouse: money(pkgPrice("fullhouse")), flagship: money(pkgPrice("flagship")) })[S.qual.budget]}` : false,
      S.qual ? `🗓️ *${T.waWhen}:* ${T.qual.timelineOpts[S.qual.timeline]}` : false,
      null, ask, null, `${T.waLink}: ${reportUrl()}`,
    ].filter((x) => x !== false).map((x) => x || "").join("\n");
    const weekly = money(r.total / 4.33);
    const pricingHref = `/${lang === "es" ? "?lang=es" : ""}#pricing`;
    const months = r.gain > 0 ? Math.max(1, Math.ceil(pkgPrice(rec) / r.gain)) : 0;

    const bridge = qualified ? `
      <section class="scan__bridge">
        <p class="mono case__eyebrow"><span class="dot"></span>${esc(T.qEyebrow)}</p>
        <h2>${esc(T.qTitle)}</h2>
        <p>${T.qSub(esc(pkgName(rec)))} ${months ? esc(T.payback(pkgName(rec), months)) : ""}</p>
        <ol><li>${esc(T.cta1)}</li><li>${esc(T.cta2)}</li><li>${esc(T.cta3(PR.slots, weekly))}</li></ol>
        <div class="fx-ctas">
          <a class="btn btn--wa" id="scanClaim" href="${wa(waLines(T.waClaim))}" target="_blank" rel="noopener">${esc(T.claim)}</a>
          <a class="btn btn--line" href="${pricingHref}">${esc(T.seePkg)}</a>
        </div>
      </section>` : (() => {
      const fixes = r.leaks.filter((l) => l.amount > 0).flatMap((l) => T.fixes[l.id]).slice(0, 5);
      if (fixes.length < 5) for (const k of ["maps", "site", "reply"]) for (const fx of T.fixes[k]) if (fixes.length < 5 && !fixes.includes(fx)) fixes.push(fx);
      const p = PR.packages.presence, price = pkgPrice("presence");
      const pay = p.plan === 3 ? T.pay3(money(Math.round(price * 0.4))) : T.pay2(money(Math.round(price / 2)));
      return `
      <h2 class="scan__h">${esc(T.uTitle)}</h2>
      <p class="fx-note">${esc(T.uSub)}</p>
      <ol class="scan__fixes">${fixes.map((x) => `<li>${esc(x)}</li>`).join("")}</ol>
      ${S.qual && S.qual.authority === "research" ? `<p class="fx-note" style="color:var(--cream)">${esc(T.uResearch)}</p>` : ""}
      <p class="fx-note">${esc(T.uOffer(pkgName("presence"), money(price), pay))}</p>
      <div class="fx-ctas">
        <button class="btn btn--red" type="button" id="scanShare">${esc(T.share)}</button>
        <a class="btn btn--line" id="scanAsk" href="${wa(waLines(T.waAsk))}" target="_blank" rel="noopener">${esc(T.uWa)}</a>
      </div>`;
    })();

    const usedSrc = [...new Set(Object.values(FN.LEAKS).flatMap((l) => l.src))];
    const status = S.shared ? "" : S.saved && S.saved.emailed ? T.emailed : S.saved && S.saved.stored ? "" : T.notSaved;
    show(`
      <p class="mono case__eyebrow"><span class="dot"></span>${esc(T.resEyebrow)}</p>
      <h1 class="fx-hero__title" style="font-size:clamp(34px,5vw,64px)">${T.resTitle(esc(biz || ""))}</h1>
      <div class="scan__delta">
        <div><span class="mono">${esc(T.now)}</span><b>${money(r.R)}</b></div>
        <div class="is-leak"><span class="mono">${esc(T.leak)}</span><b>−${money(r.total)}</b></div>
        <div class="is-fixed"><span class="mono">${esc(T.fixed)}</span><b>${money(r.fixed)}</b><small>${esc(T.fixedNote)}</small></div>
      </div>
      <p class="scan__year">${T.year(money(r.gain * 12))}</p>
      ${status ? `<p class="scan__status">${esc(status)}</p>` : ""}
      ${bridge}
      <h2 class="scan__h">${esc(T.leaksTitle)}</h2>
      <ul class="scan__leaks">${r.leaks.map(leakRow).join("")}</ul>
      <details class="scan__method"><summary class="mono">${esc(T.method)}</summary><p>${esc(T.methodText)}</p>
        <ol>${usedSrc.map((k) => `<li>${SRC[k].url ? `<a href="${SRC[k].url}" target="_blank" rel="noopener">${esc(SRC[k].name)}</a>` : esc(SRC[k].name)}</li>`).join("")}</ol></details>
      <div class="fx-ctas">
        ${qualified ? `<button class="btn btn--line" type="button" id="scanShare">${esc(T.share)}</button>` : ""}
        <button class="link mono" type="button" id="scanAgain">${esc(T.again)}</button>
      </div>`);
    const share = $("#scanShare");
    if (share) share.addEventListener("click", async () => {
      const u = reportUrl();
      try { if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share({ url: u, title: document.title }); else await navigator.clipboard.writeText(u); share.textContent = T.shared; } catch (e) { prompt("", u); }
      track("Scan Share", {});
    });
    const claim = $("#scanClaim"), ask = $("#scanAsk");
    if (claim) claim.addEventListener("click", () => track("Scan WhatsApp", { kind: "claim", rec }));
    if (ask) ask.addEventListener("click", () => track("Scan WhatsApp", { kind: "ask", rec }));
    $("#scanAgain").addEventListener("click", () => {
      S.i = 0; S.a = {}; S.speed = null; S.contact = null; S.qual = null; S.shared = false;
      try { sessionStorage.removeItem(KEY); } catch (e) {}
      history.replaceState(null, "", location.pathname + location.search);
      renderStep();
    });
  }

  // ---------- Start ----------
  const startBtn = $("#scanStart");
  startBtn.disabled = false;
  startBtn.addEventListener("click", () => { track("Scan Start", { from: source, h: hv }); renderStep(); });

  // A shared report (#r=…) opens straight on the results.
  const m = location.hash.match(/^#r=([\w-]+)/);
  if (m) {
    try {
      const d = JSON.parse(unb64(m[1]));
      if (d && d.a && FN.SECTORS.some((s) => s.id === d.a.sector)) {
        S.a = d.a; S.speed = d.s || null; S.shared = true;
        renderResults({ qualified: true, rec: compute(S.a, S.speed).rec });
        track("Scan Report Open", {});
        return;
      }
    } catch (e) {}
  }
  // Pick up where the visitor left off in this tab.
  try {
    const s = JSON.parse(sessionStorage.getItem(KEY) || "null");
    if (s && s.a && s.a.sector && s.i > 0) { S.a = s.a; S.speed = s.speed; S.i = Math.min(s.i, steps().length); }
  } catch (e) {}
})();
