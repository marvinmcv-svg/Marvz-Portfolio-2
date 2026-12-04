/* Marvz Studio · Services page: shows each "from" price in the visitor's market
   (the static HTML has US$ for search engines and no-JS visitors), and logs clicks. */
(function () {
  const { FN, lang, M, money, servicePrice, track } = window.MARVZ_FN;
  const T = FN.SVC[lang];
  for (const el of document.querySelectorAll("[data-svc-price]")) {
    const s = FN.SERVICES.find((x) => x.id === el.dataset.svcPrice);
    if (!s) continue;
    const p = servicePrice(s);
    let txt = `${T.from} ${money(p.value)}${p.monthly ? T.fromMo : ""}`;
    if (p.mo) txt += ` + ${money(p.mo)}${T.fromMo}`;
    if (p.custom) txt += ` · ${T.custom}`;
    el.textContent = txt;
  }
  const note = document.querySelector("[data-price-note]");
  if (note) note.textContent = `${T.priceNote} (${M.cur})`;
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-track]");
    if (t) track(t.dataset.track, { service: t.dataset.trackService });
  });
})();
