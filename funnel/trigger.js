/* Marvz Studio · "Before you go" nudge on the home page.
   Shown once at most every 14 days, never on top of an open overlay or project:
   on desktop when the pointer leaves through the top of the window (after 12 s),
   on touch screens after 50 s of browsing. Points to the free Leak Scan. */
(function () {
  const KEY = "marvz-nudge", WAIT_DAYS = 14;
  const TXT = {
    en: ["Before you go: what is your website costing you?", "A free 2-minute scan shows how many bookings, orders and enquiries you lose each month, and where.", "Run the free scan", "No thanks"],
    es: ["Antes de irte: ¿cuánto te está costando tu web?", "Un escaneo gratis de 2 minutos te muestra cuántas reservas, pedidos y consultas pierdes cada mes, y dónde.", "Hacer el escaneo gratis", "No, gracias"],
  };
  try {
    const last = Number(localStorage.getItem(KEY) || 0);
    if (Date.now() - last < WAIT_DAYS * 864e5) return;
  } catch (e) { return; }
  const t0 = Date.now();
  const busy = () => document.querySelector(".overlay.is-open, .drawer.is-open") || document.body.classList.contains("index-open");
  let shown = false;

  function show(trigger) {
    if (shown || busy()) return;
    shown = true;
    try { localStorage.setItem(KEY, String(Date.now())); } catch (e) {}
    const l = document.documentElement.lang === "es" ? "es" : "en", [h, p, go, no] = TXT[l];
    const el = document.createElement("aside");
    el.className = "scan-nudge";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", h);
    el.innerHTML = `<strong>${h}</strong><p>${p}</p><div><a class="btn btn--red" href="/scan/${l === "es" ? "es/" : ""}?from=exit">${go} →</a><button class="link mono" type="button">${no}</button></div>`;
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add("is-on"));
    const close = () => { el.classList.remove("is-on"); setTimeout(() => el.remove(), 500); document.removeEventListener("keydown", onKey); };
    const onKey = (e) => { if (e.key === "Escape") close(); };
    el.querySelector("button").addEventListener("click", close);
    document.addEventListener("keydown", onKey);
    if (window.va) window.va("event", { name: "Scan Nudge", data: { trigger } });
  }

  if (matchMedia("(pointer: fine)").matches) {
    document.addEventListener("mouseout", (e) => {
      if (!e.relatedTarget && e.clientY <= 0 && Date.now() - t0 > 12000) show("exit");
    });
  } else {
    setTimeout(function tick() { if (busy()) return setTimeout(tick, 10000); show("timer"); }, 50000);
  }
})();
