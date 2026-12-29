/* Marvz Studio · Hover roam
   Hover any project screenshot and its homepage glides past inside the frame, top to
   bottom, so you can see the features without leaving the page. Leave and it eases back.

   Zero markup: every <img> that points at /assets/work/<slug>(-sm|-xs).webp is picked up,
   including ones rendered later (the project canvas, the list, the drawer). Projects with a
   tall capture (listed in window.MARVZ_LONG by scripts/seo.js) roam through it; the rest get
   a slow pan and zoom. Mouse and pen only, and never with reduced motion. */
(function () {
  "use strict";
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const LONG = window.MARVZ_LONG || {};
  const RX = /\/assets\/work\/([a-z0-9-]+?)(?:-sm|-xs)?\.webp/;
  const FRAME = ".tile__img, .card__shot .win, .case__win .win, .drawer__shot, .shot, .case-card .tile__img, .win";

  const css = document.createElement("style");
  css.textContent = `
  [data-roam] { position: relative; overflow: hidden; }
  [data-roam] > .roam { position: absolute; left: 0; top: 0; width: 100% !important; height: auto !important; aspect-ratio: auto !important; object-fit: fill !important; max-width: none; border-radius: 0 !important; z-index: 2; opacity: 0; pointer-events: none; will-change: transform; transition: opacity .35s ease; }
  [data-roam].is-roam > .roam { opacity: 1; }
  [data-roam] > .roam-bar { position: absolute; z-index: 3; right: 6px; top: 8px; bottom: 8px; width: 4px; border-radius: 4px; background: rgba(13,10,10,.18); opacity: 0; transition: opacity .3s; pointer-events: none; }
  [data-roam] > .roam-bar i { position: absolute; left: 0; right: 0; top: 0; height: 22%; border-radius: 4px; background: #ff3831; }
  [data-roam].is-roam > .roam-bar { opacity: 1; }
  [data-roam] > img:not(.roam) { transition: transform 1.6s cubic-bezier(.16,1,.3,1); }
  [data-roam].is-pan > img:not(.roam) { transform: scale(1.08) translateY(-3%); }
  `;
  document.head.appendChild(css);

  function reset(frame) {
    const st = frame._roam;
    if (!st) return;
    st.anim && st.anim.cancel(); st.barAnim && st.barAnim.cancel();
    frame.querySelectorAll(":scope > .roam, :scope > .roam-bar").forEach((x) => x.remove());
    st.img = st.bar = st.anim = st.barAnim = null;
    frame.classList.remove("is-roam", "is-pan");
  }

  function attach(img) {
    if (img.classList.contains("roam") || /-long\.webp/.test(img.getAttribute("src") || "")) return;
    const m = (img.getAttribute("src") || "").match(RX);
    if (!m) return;
    const frame = img.closest(FRAME) || img.parentElement;
    if (!frame) return;
    if (frame._roam) { if (frame._roam.slug !== m[1]) { reset(frame); frame._roam.slug = m[1]; frame.dataset.roam = m[1]; } return; }
    const st = frame._roam = { slug: m[1], img: null, bar: null, anim: null, barAnim: null, inside: false };
    frame.dataset.roam = st.slug;

    const start = () => {
      const slug = st.slug;
      if (!(slug in LONG)) { frame.classList.add("is-pan"); return; }
      if (!st.img) {
        st.img = new Image();
        st.img.className = "roam";
        st.img.alt = "";
        st.img.decoding = "async";
        st.img.src = `/assets/work/${slug}-long.webp${LONG[slug] ? "?v=" + LONG[slug] : ""}`;
        st.bar = document.createElement("span"); st.bar.className = "roam-bar"; st.bar.innerHTML = "<i></i>";
        frame.append(st.img, st.bar);
      }
      const im = st.img;
      const go = () => {
        if (!st.inside || st.img !== im) return;
        const fh = frame.clientHeight, dist = im.offsetHeight - fh;
        if (dist <= 8) return;
        frame.classList.add("is-roam");
        st.anim && st.anim.cancel(); st.barAnim && st.barAnim.cancel();
        const dur = Math.max(4200, Math.min(15000, (dist / fh) * 1700));
        // Glide down, linger a beat at each end, then come back up: a slow tour of the homepage.
        const opts = { duration: dur, easing: "cubic-bezier(.45,0,.25,1)", fill: "forwards", iterations: Infinity, direction: "alternate" };
        st.anim = im.animate([{ transform: "translateY(0)" }, { transform: "translateY(0)", offset: 0.06 }, { transform: `translateY(${-dist}px)`, offset: 0.86 }, { transform: `translateY(${-dist}px)` }], opts);
        st.barAnim = st.bar.firstChild.animate([{ top: "0%" }, { top: "0%", offset: 0.06 }, { top: "78%", offset: 0.86 }, { top: "78%" }], opts);
      };
      if (im.complete && im.naturalHeight) go(); else im.onload = go;
    };
    const stop = () => {
      st.inside = false;
      frame.classList.remove("is-pan", "is-roam");
      if (!st.anim || !st.img) return;
      const now = getComputedStyle(st.img).transform;
      st.anim.cancel(); st.barAnim && st.barAnim.cancel();
      st.anim = st.img.animate([{ transform: now }, { transform: "translateY(0)" }], { duration: 650, easing: "cubic-bezier(.16,1,.3,1)", fill: "forwards" });
    };
    frame.addEventListener("pointerenter", (e) => { if (e.pointerType === "touch") return; st.inside = true; start(); });
    frame.addEventListener("pointerleave", stop);
  }

  const scan = (root) => (root.querySelectorAll ? root.querySelectorAll('img[src*="/assets/work/"]') : []).forEach(attach);
  const boot = () => {
    scan(document);
    new MutationObserver((list) => list.forEach((r) => r.addedNodes.forEach((n) => { if (n.nodeType !== 1) return; if (n.tagName === "IMG") attach(n); else scan(n); })))
      .observe(document.body, { childList: true, subtree: true });
    // The drawer swaps its image src in place: follow it.
    const dImg = document.getElementById("dImg");
    if (dImg) new MutationObserver(() => attach(dImg)).observe(dImg, { attributes: true, attributeFilter: ["src"] });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
