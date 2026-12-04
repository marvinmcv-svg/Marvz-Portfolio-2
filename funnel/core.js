/* ==========================================================================
   Marvz Studio · Lead funnel helpers shared by /scan/ and /services/
   Money in the visitor's market (same rules as pricing.js), language,
   WhatsApp links and the analytics queue.
   Needs funnel/prices.js (window.MARVZ_PRICES) and funnel/config.js (window.MARVZ_FUNNEL).
   ========================================================================== */
(function () {
  const PR = window.MARVZ_PRICES, FN = window.MARVZ_FUNNEL;
  const lang = document.documentElement.lang === "es" ? "es" : "en";
  window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };

  // Same as pricing.js: saved choice, ?market= link, time zone, then browser region.
  const EU_CC = "AT BE CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK".split(" ");
  function detectMarket() {
    try { const q = new URLSearchParams(location.search).get("market"); if (q && PR.markets[q.toUpperCase()]) return q.toUpperCase(); } catch (e) {}
    try { const s = localStorage.getItem("marvz-market"); if (s && PR.markets[s]) return s; } catch (e) {}
    let tz = "";
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) {}
    if (tz === "Europe/London") return "UK";
    if (tz.startsWith("Australia/")) return "AU";
    if (/^America\/(Mexico_City|Cancun|Merida|Monterrey|Matamoros|Chihuahua|Ciudad_Juarez|Ojinaga|Mazatlan|Bahia_Banderas|Hermosillo|Tijuana)$/.test(tz)) return "MX";
    if (/^America\/(Toronto|Vancouver|Edmonton|Winnipeg|Halifax|St_Johns|Regina|Swift_Current|Moncton|Glace_Bay|Goose_Bay|Whitehorse|Dawson|Dawson_Creek|Fort_Nelson|Creston|Iqaluit|Rankin_Inlet|Resolute|Cambridge_Bay|Inuvik|Atikokan|Blanc-Sablon)$/.test(tz)) return "CA";
    if (tz.startsWith("Europe/")) return "EU";
    if (/^(America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Detroit|Boise|Juneau|Sitka|Nome|Adak|Menominee|Indiana\/.+|Kentucky\/.+|North_Dakota\/.+)|Pacific\/Honolulu)$/.test(tz)) return "US";
    for (const l of navigator.languages || [navigator.language || ""]) {
      const cc = (l.split("-")[1] || "").toUpperCase();
      if (cc === "US" || cc === "CA" || cc === "MX" || cc === "AU") return cc;
      if (cc === "GB") return "UK";
      if (EU_CC.includes(cc)) return "EU";
    }
    return "US";
  }
  const mkt = detectMarket();
  const M = PR.markets[mkt];

  // Clean prices, exactly like pricing.js.
  function nice(v, monthly) {
    if (v <= 0) return 0;
    if (v < 100) return Math.max(9, Math.round(v / 10) * 10 - 1);
    if (v < 1000) return monthly || v < 300 ? Math.round(v / 10) * 10 - 1 : Math.round(v / 50) * 50 - 10;
    if (v < 10000) return Math.round(v / 100) * 100 - 10;
    return Math.round(v / 1000) * 1000 - 100;
  }
  const pv = (usd, monthly) => (!usd ? 0 : M.f === 1 ? usd : nice(usd * M.f, monthly));
  const round2 = (v) => { if (v <= 0) return 0; const p = Math.pow(10, Math.max(0, Math.floor(Math.log10(v)) - 1)); return Math.round(v / p) * p; };
  const money = (v) => M.sym + Math.round(v).toLocaleString(lang === "es" ? "es-BO" : "en-US");
  const pkgPrice = (id) => PR.packages[id].price[mkt];
  const pkgName = (id) => PR.packages[id][lang];

  // A service's "from" price in this market: { value, monthly, custom }.
  function servicePrice(s) {
    const p = s.price;
    if (p.pkg) return { value: pkgPrice(p.pkg) };
    if (p.care) return { value: pv(PR.care[p.care], true), monthly: true };
    const value = p.addons.reduce((t, id) => t + pv(PR.addons[id].price), 0);
    const mo = p.addons.reduce((t, id) => t + pv(PR.addons[id].monthly || 0, true), 0);
    return { value, mo, custom: !!s.custom };
  }

  const wa = (text) => `https://wa.me/${PR.whatsapp}?text=${encodeURIComponent(text)}`;
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const track = (name, data) => { try { window.va("event", { name, data }); } catch (e) {} };

  // Remember the language chosen with the EN/ES links, like the case-study pages.
  document.addEventListener("click", (e) => {
    const l = e.target.closest("[data-setlang]");
    if (l) try { localStorage.setItem("lang", l.dataset.setlang); } catch (_) {}
  });

  window.MARVZ_FN = { PR, FN, lang, mkt, M, pv, nice, round2, money, pkgPrice, pkgName, servicePrice, wa, esc, track };
})();
