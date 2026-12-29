/* Marvz Studio · home page behaviour
   Hero carousel (colour flood, pieces, tabs), squishy Marvin, scroll motion (GSAP +
   ScrollTrigger + Lenis when they load, IntersectionObserver otherwise), the problem
   story, service scenes, the motion lab, the work rail and the floating quote button.
   Everything here is an enhancement: the HTML already reads as a finished page. */
(function () {
  "use strict";

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fine = matchMedia("(pointer: fine)").matches;
  const G = window.gsap, ST = window.ScrollTrigger;
  const hasGsap = !!(G && ST) && !reduce;
  window.__motionReady = true;
  const track = (name) => { try { window.MarvzTrack && window.MarvzTrack(name); } catch (e) {} };

  /* ---------- Header ---------- */
  const hd = $("#hd");
  const onScroll = () => {
    hd.classList.toggle("is-scrolled", scrollY > 12);
    document.body.classList.toggle("past-hero", scrollY > innerHeight * 0.8);
  };
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  const burger = $("#burger"), sheet = $("#sheet");
  const setMenu = (open) => {
    burger.setAttribute("aria-expanded", String(open));
    burger.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    sheet.hidden = !open;
    sheet.classList.toggle("is-open", open);
    document.body.classList.toggle("menu-open", open);
    document.documentElement.style.overflow = open ? "hidden" : "";
    if (lenis) open ? lenis.stop() : lenis.start();
    if (open) sheet.querySelector("a").focus();
  };
  burger.addEventListener("click", () => setMenu(burger.getAttribute("aria-expanded") !== "true"));
  sheet.addEventListener("click", (e) => { if (e.target.closest("a")) setMenu(false); });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && !sheet.hidden) { setMenu(false); burger.focus(); } });

  /* ---------- Smooth scrolling ---------- */
  let lenis = null;
  if (hasGsap && window.Lenis) {
    G.registerPlugin(ST);
    lenis = new window.Lenis({ lerp: 0.11 });
    lenis.on("scroll", ST.update);
    G.ticker.add((t) => lenis.raf(t * 1000));
    G.ticker.lagSmoothing(0);
    document.addEventListener("click", (e) => {
      const a = e.target.closest('a[href^="#"]');
      if (!a || a.getAttribute("href").length < 2) return;
      const target = document.getElementById(a.getAttribute("href").slice(1));
      if (!target) return;
      e.preventDefault();
      lenis.scrollTo(target, { offset: -72, duration: 1.2 });
      history.replaceState(null, "", a.getAttribute("href"));
    });
  } else if (G && ST) G.registerPlugin(ST);

  /* ================= Hero ================= */
  const SETS = [
    { bg: "#ffd21f", disc: "#ffe36b", b: "#ff4f9a", c: "#5b3df5" },
    { bg: "#2cc8ff", disc: "#73dbff", b: "#ffd21f", c: "#ff4f9a" },
    { bg: "#ff6aa9", disc: "#ff92c0", b: "#ffd21f", c: "#1557ff" },
    { bg: "#19e36b", disc: "#62ef9b", b: "#ffd21f", c: "#5b3df5" },
  ];
  const hero = $(".hero"), heroBg = $("#heroBg"), stage = $("#stage");
  const slides = $$(".hs"), sets = $$(".stage__set"), tabs = $$(".tab");
  const pauseBtn = $("#heroPause"), theme = $('meta[name="theme-color"]');
  const DUR = 7500;
  let active = 0;

  // Pieces behind Marvin get a lower layer.
  $$(".hp").forEach((p) => { if (parseFloat(p.style.getPropertyValue("--z")) < 0) p.classList.add("is-back"); });

  function backdrop(i, flood) {
    const s = SETS[i];
    const el = document.createElement("div");
    el.className = "hb" + (flood ? " is-flood" : "");
    el.style.background = s.bg;
    el.innerHTML = `<i class="hb__disc mg-drift" style="background:${s.disc}"></i>
      <span class="hb__burst" style="color:${s.b}"><i></i></span>
      <i class="hb__c mg-drift" style="background:${s.c}"></i>
      <svg class="hb__sq mg-sway" viewBox="0 0 220 34" fill="none"><path d="M8 17c17-20 34-20 51 0s34 20 51 0 34-20 51 0 34 20 51 0" stroke="${s.b}" stroke-width="11" stroke-linecap="round"/></svg>
      <svg class="hb__plus mg-spin" viewBox="0 0 24 24"><path d="M9 0h6v9h9v6h-9v9H9v-9H0V9h9z" fill="${s.c}"/></svg>
      <span class="hb__dots"></span>`;
    if (flood) {
      // The colour opens from behind Marvin.
      const hr = hero.getBoundingClientRect(), sr = stage.getBoundingClientRect();
      el.style.setProperty("--fx", `${((sr.left + sr.width / 2 - hr.left) / hr.width) * 100}%`);
      el.style.setProperty("--fy", `${((sr.top + sr.height * 0.42 - hr.top) / hr.height) * 100}%`);
    }
    heroBg.appendChild(el);
    if (flood) setTimeout(() => { while (heroBg.children.length > 1) heroBg.firstElementChild.remove(); }, 1050);
  }
  backdrop(0, false);

  function go(i, user) {
    i = (i + slides.length) % slides.length;
    if (i === active) return;
    active = i;
    slides.forEach((s, k) => { s.dataset.active = String(k === i); s.inert = k !== i; });
    sets.forEach((s, k) => { s.dataset.active = String(k === i); });
    tabs.forEach((t, k) => { t.setAttribute("aria-selected", String(k === i)); t.tabIndex = k === i ? 0 : -1; t.style.setProperty("--p", 0); });
    backdrop(i, !reduce);
    hero.style.background = SETS[i].bg;
    if (theme) theme.setAttribute("content", SETS[i].bg);
    elapsed = 0;
    if (user) track("hero-tab-" + i);
  }

  // Autoplay with a real clock, so pausing keeps the progress.
  let elapsed = 0, last = performance.now(), hover = false, focus = false, userPaused = reduce, onScreen = true;
  const playing = () => !hover && !focus && !userPaused && onScreen && !document.hidden;
  (function tick(now) {
    const dt = Math.min(100, now - last); last = now;
    if (playing()) {
      elapsed += dt;
      tabs[active].style.setProperty("--p", Math.min(1, elapsed / DUR).toFixed(4));
      if (elapsed >= DUR) go(active + 1);
    }
    requestAnimationFrame(tick);
  })(last);
  hero.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") hover = true; });
  hero.addEventListener("pointerleave", () => { hover = false; });
  hero.addEventListener("focusin", () => { focus = true; });
  hero.addEventListener("focusout", (e) => { if (!hero.contains(e.relatedTarget)) focus = false; });
  if ("IntersectionObserver" in window) new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; }, { threshold: 0.3 }).observe(hero);
  const setPause = (p) => {
    userPaused = p;
    pauseBtn.setAttribute("aria-label", p ? "Play the slides" : "Pause the slides");
    pauseBtn.querySelector("use").setAttribute("href", p ? "#i-play" : "#i-pause");
  };
  setPause(userPaused);
  pauseBtn.addEventListener("click", () => setPause(!userPaused));
  tabs.forEach((t, k) => t.addEventListener("click", () => go(k, true)));
  $(".tabs").addEventListener("keydown", (e) => {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    go(active + d, true);
    tabs[active].focus();
  });

  // Pieces follow the cursor by depth.
  if (fine && !reduce) {
    let raf = 0, px = 0, py = 0;
    hero.addEventListener("pointermove", (e) => {
      const r = hero.getBoundingClientRect();
      px = ((e.clientX - r.left) / r.width - 0.5) * 2;
      py = ((e.clientY - r.top) / r.height - 0.5) * 2;
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; hero.style.setProperty("--px", px.toFixed(3)); hero.style.setProperty("--py", py.toFixed(3)); });
    });
  }

  /* ---------- Intro: Welcome to Marvz Studio (once per visit) ---------- */
  const introEl = $("#intro");
  const introOn = introEl && !document.documentElement.classList.contains("no-intro") && getComputedStyle(introEl).display !== "none";
  if (introOn) {
    document.body.classList.add("intro-on");
    if (lenis) lenis.stop();
    const letters = $$(".intro__word span, .intro__word b", introEl);
    letters.forEach((l, k) => l.style.setProperty("--n", k));
    const num = $("#introNum");
    let tl = null;
    const finish = () => {
      if (introEl.classList.contains("is-done")) return;
      try { sessionStorage.setItem("marvz-intro", "1"); } catch (e) {}
      introEl.classList.add("is-done");
      document.body.classList.remove("intro-on");
      if (lenis) lenis.start();
      if (ST) ST.refresh();
    };
    const skip = () => { if (tl) tl.kill(); finish(); };
    introEl.addEventListener("click", skip);
    addEventListener("keydown", skip, { once: true });
    if (G) {
      introEl.classList.add("is-gsap");
      const o = { v: 0 };
      G.set(introEl, { clipPath: "circle(150% at 50% 50%)" });
      tl = G.timeline({ onComplete: finish });
      tl.from(".intro__mark", { scale: 0, rotate: -200, duration: 0.9, ease: "back.out(1.8)" })
        .from(".intro__welcome", { yPercent: 120, opacity: 0, duration: 0.6, ease: "expo.out" }, "-=0.45")
        .from(letters, { yPercent: 115, rotate: 8, duration: 0.85, ease: "expo.out", stagger: 0.035 }, "-=0.4")
        .to(o, { v: 100, duration: 1.3, ease: "power2.inOut", onUpdate: () => { num.textContent = String(Math.round(o.v)).padStart(2, "0"); } }, 0.2)
        .to(".intro__mark", { rotate: 360, duration: 0.9, ease: "power3.inOut" }, "-=0.5")
        .to(".intro__in", { yPercent: -18, opacity: 0, duration: 0.6, ease: "power3.in" }, "+=0.15")
        .to(introEl, { clipPath: "circle(0% at 50% 50%)", duration: 0.9, ease: "expo.inOut" }, "-=0.35");
    } else {
      let n = 0;
      const t = setInterval(() => { n = Math.min(100, n + 4); num.textContent = String(n).padStart(2, "0"); if (n >= 100) { clearInterval(t); setTimeout(finish, 300); } }, 50);
    }
  }

  /* ================= Scroll motion ================= */
  function revealFallback() {
    const els = $$("[data-reveal]");
    if (!("IntersectionObserver" in window) || reduce) { els.forEach((el) => (el.style.opacity = 1)); return; }
    const io = new IntersectionObserver((en) => en.forEach((e) => {
      if (!e.isIntersecting) return;
      const el = e.target;
      el.style.transition = "opacity 1.1s cubic-bezier(.16,1,.3,1), transform 1.1s cubic-bezier(.16,1,.3,1)";
      el.style.transform = "translateY(28px)";
      requestAnimationFrame(() => { el.style.opacity = 1; el.style.transform = ""; });
      io.unobserve(el);
    }), { rootMargin: "0px 0px -10% 0px" });
    els.forEach((el) => io.observe(el));
  }

  function countUp(el) {
    const to = Number(el.dataset.count);
    if (reduce || !to) { el.textContent = String(to); return; }
    const t0 = performance.now(), d = 1800;
    const step = (now) => { const k = Math.min(1, (now - t0) / d); el.textContent = String(Math.round(to * (1 - Math.pow(1 - k, 3)))); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((en) => en.forEach((e) => { if (e.isIntersecting) { countUp(e.target); io.unobserve(e.target); } }), { threshold: 0.6 });
    $$("[data-count]").forEach((el) => io.observe(el));
  }

  if (hasGsap) {
    G.set("[data-reveal]", { y: 28 });
    ST.batch("[data-reveal]", {
      start: "top 90%", once: true,
      onEnter: (els) => G.to(els, { opacity: 1, y: 0, duration: 1.1, ease: "expo.out", stagger: 0.08, overwrite: true }),
    });
    // Section titles: words rise in.
    $$(".sh__t, .loud").forEach((el) => {
      const words = el.querySelectorAll(".jw");
      if (!words.length) return;
      G.from(words, { yPercent: 70, opacity: 0, rotate: 4, duration: 1.1, ease: "expo.out", stagger: 0.045, scrollTrigger: { trigger: el, start: "top 88%", once: true } });
    });
    // Case-study objects move at different speeds.
    $$("[data-speed]").forEach((el) => {
      G.fromTo(el, { y: () => -Number(el.dataset.speed) * 300 }, { y: () => Number(el.dataset.speed) * 300, ease: "none", scrollTrigger: { trigger: el.closest(".case"), start: "top bottom", end: "bottom top", scrub: 0.5, invalidateOnRefresh: true } });
    });
    // Statement: words light up as you read.
    const st = $(".statement__text");
    if (st) {
      const walk = (node) => {
        [...node.childNodes].forEach((n) => {
          if (n.nodeType === 1) { walk(n); return; }
          if (n.nodeType !== 3 || !n.nodeValue.trim()) return;
          const frag = document.createDocumentFragment();
          n.nodeValue.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
            const s = document.createElement("span"); s.className = "wd"; s.textContent = part; frag.appendChild(s);
          });
          n.replaceWith(frag);
        });
      };
      st.setAttribute("aria-label", st.textContent.replace(/\s+/g, " ").trim());
      walk(st);
      st.dataset.splitReady = "";
      const words = $$(".wd", st);
      words.forEach((w) => w.style.setProperty("--o", 0.22));
      ST.create({
        trigger: st, start: "top 80%", end: "bottom 45%", scrub: 0.5,
        onUpdate: (s) => {
          const n = s.progress * words.length;
          words.forEach((w, k) => w.style.setProperty("--o", (0.22 + 0.78 * Math.max(0, Math.min(1, n - k))).toFixed(3)));
          $$("mark", st).forEach((m) => { const first = m.querySelector(".wd"); m.classList.toggle("is-on", words.indexOf(first) < n - 1); });
        },
      });
    }
    // Process line fills, Marvin rides down it, steps light up.
    const steps = $("#steps");
    if (steps) {
      const items = $$(".step", steps);
      ST.create({
        trigger: steps, start: "top 65%", end: "bottom 65%", scrub: 0.5,
        onUpdate: (s) => {
          steps.style.setProperty("--prog", s.progress.toFixed(4));
          const y = steps.getBoundingClientRect().top + s.progress * steps.offsetHeight;
          items.forEach((it) => { const r = it.getBoundingClientRect(); it.classList.toggle("is-lit", r.top + r.height / 2 <= y + 2); });
        },
      });
      steps.style.setProperty("--prog", 0);
    }
    // Marvin: the photo opens, the orbit of real projects spins, the title rises line by line,
    // chips pop and the outlined name slides behind. Pinned on large screens, plain reveals elsewhere.
    const mvSec = $("#marvin");
    if (mvSec) {
      const mm = G.matchMedia();
      mm.add("(min-width: 960px) and (min-height: 700px)", () => {
        const tl = G.timeline({ scrollTrigger: { trigger: mvSec, start: "top top", end: "+=1600", scrub: 0.6, pin: ".mv__pin", anticipatePin: 1 } });
        tl.from(".mv__photo", { clipPath: "circle(0% at 50% 50%)", scale: 1.25, rotate: -12, duration: 1, ease: "power2.out" }, 0)
          .from(".mv__photo img", { scale: 1.4, duration: 1.2 }, 0)
          .from(".mv__orbit li", { scale: 0, opacity: 0, duration: 0.6, stagger: 0.07, ease: "back.out(2)" }, 0.3)
          .from(".mv__title .ln > span", { yPercent: 110, duration: 0.7, stagger: 0.18, ease: "power3.out" }, 0.15)
          .from(".mv__lead, .mv__eye", { y: 40, opacity: 0, duration: 0.6 }, 0.6)
          .from(".mv__chips li", { scale: 0, rotate: -30, duration: 0.5, stagger: 0.1, ease: "back.out(2.4)" }, 0.8)
          .from(".mv__hi", { scale: 0, rotate: -40, duration: 0.5, ease: "back.out(2.4)" }, 0.9)
          .from(".mv__stats li", { y: 60, opacity: 0, duration: 0.5, stagger: 0.1, ease: "back.out(1.6)" }, 1.1)
          .from(".mv__btns", { y: 30, opacity: 0, duration: 0.5 }, 1.35)
          .fromTo(".mv__word", { xPercent: 0 }, { xPercent: -30, duration: 2, ease: "none" }, 0)
          .fromTo(".mv__disc", { scale: 0.6 }, { scale: 1.1, duration: 2, ease: "none" }, 0)
          .fromTo(".mv__dot", { y: 120 }, { y: -160, duration: 2, ease: "none" }, 0)
          .to({}, { duration: 0.4 });
        return () => tl.kill();
      });
      mm.add("(max-width: 959px), (max-height: 699px)", () => {
        G.from(".mv__photo", { clipPath: "circle(0% at 50% 50%)", rotate: -12, duration: 1.2, ease: "expo.out", scrollTrigger: { trigger: ".mv__stage", start: "top 80%", once: true } });
        G.from(".mv__title .ln > span", { yPercent: 110, duration: 1, stagger: 0.12, ease: "expo.out", scrollTrigger: { trigger: ".mv__title", start: "top 85%", once: true } });
        G.from(".mv__chips li, .mv__hi", { scale: 0, duration: 0.7, stagger: 0.08, ease: "back.out(2)", scrollTrigger: { trigger: ".mv__stage", start: "top 70%", once: true } });
        G.to(".mv__word", { xPercent: -25, ease: "none", scrollTrigger: { trigger: mvSec, start: "top bottom", end: "bottom top", scrub: 0.6 } });
      });
    }
    document.fonts && document.fonts.ready.then(() => ST.refresh());
    addEventListener("load", () => ST.refresh());
  } else {
    revealFallback();
    $$(".step").forEach((s) => s.classList.add("is-lit"));
  }

  /* ---------- Problem story: the shop reacts to each card ---------- */
  const shop = $("#shop"), problem = $("#problem");
  if (shop && "IntersectionObserver" in window && !reduce) {
    const setState = (n) => { shop.dataset.state = String(n); problem.classList.toggle("is-fixed", n === 4); };
    const io = new IntersectionObserver((en) => en.forEach((e) => {
      if (!e.isIntersecting) return;
      setState(Number(e.target.dataset.step || 0));
    }), { rootMargin: "-48% 0px -48% 0px" });
    $$(".pcard").forEach((c) => io.observe(c));
    const head = $(".problem__head");
    head.dataset.step = 0;
    io.observe(head);
  } else if (shop) { shop.dataset.state = "4"; problem.classList.add("is-fixed"); }

  /* ---------- Loops play only on screen ---------- */
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((en) => en.forEach((e) => e.target.classList.toggle("is-on", e.isIntersecting)), { threshold: 0.15 });
    $$(".svc__scene, .lc__stage").forEach((el) => io.observe(el));
  }

  /* ---------- Marquee: a hidden copy makes the loop seamless ---------- */
  $$(".marq__track").forEach((t) => {
    const move = document.createElement("div"); move.className = "marq__move";
    t.replaceWith(move); move.appendChild(t);
    const c = t.cloneNode(true); c.setAttribute("aria-hidden", "true"); move.appendChild(c);
  });

  /* ---------- Work rail ---------- */
  const WORK = [
    ["bubble-tea-house", "Bubble Tea House", "Bubble tea · Santa Cruz", "Build your cup step by step, then order or book a table in one WhatsApp message.", "/projects/#bubble-tea-house", "#ff6aa9"],
    ["pollos-kiky", "Pollos Kiky", "Chicken chain · 12 branches", "The deal of the day, the order built on the site and sent to WhatsApp.", "/projects/#pollos-kiky", "#5b3df5"],
    ["pollos-el-solar", "Pollos El Solar", "Chicken chain · 14 branches", "Order in about a minute and the nearest branch cooks it. No app commissions.", "/projects/#pollos-el-solar", "#ffd21f"],
    ["flow-bolivia", "FLOW", "Drinks brand · Bolivia", "Four flavours, four colours, and where to buy them across Bolivia.", "/projects/#flow-bolivia", "#19e36b"],
    ["biguer", "BIGUER", "Smash burgers · Santa Cruz", "A combo builder, ordering in four steps and BigIA to help people choose.", "/projects/#biguer", "#ff7a1a"],
    ["clinica-rengel", "Clínica Rengel", "Dental clinic · Santa Cruz", "A 3D tooth explains the treatment before patients book on WhatsApp.", "/projects/#clinica-rengel", "#2cc8ff"],
    ["papu-smash", "Papu Smash", "Smash burgers · Equipetrol", "Build your own stack with a live price and send it to WhatsApp.", "/projects/#papu-smash", "#ff3831"],
    ["tinto-carnes-vinos", "TINTO carnes & vinos", "Steakhouse · Santa Cruz", "A cellar of 1,500 wines, private rooms and table bookings online.", "/projects/#tinto-carnes-vinos", "#ff4f9a"],
    ["bencar", "Bencar", "Apple reseller · Bolivia", "3D motion, and an AI receptionist answering from the live catalog.", "/marvin/work/stores/#bencar", "#1557ff"],
  ];
  const trackEl = $("#railTrack");
  if (trackEl) {
    trackEl.innerHTML = WORK.map(([slug, name, sector, result, href, tint], i) => `
      <a class="card" href="${href}" style="--tint:${tint}">
        <div class="card__shot"><div class="win"><div class="win__bar" aria-hidden="true"><i></i><i></i><i></i></div>
          <img loading="lazy" decoding="async" src="/assets/work/${slug}-sm.webp" srcset="/assets/work/${slug}-xs.webp 480w, /assets/work/${slug}-sm.webp 800w" sizes="(max-width: 760px) 78vw, 400px" width="800" height="500" alt="${name} website"></div></div>
        <div class="card__meta"><p class="mono">${String(i + 1).padStart(2, "0")} · ${sector}</p><h3>${name}</h3><p>${result}</p><span class="card__go" aria-hidden="true"><svg><use href="#i-arrow-ur"/></svg></span></div>
      </a>`).join("");
    const rail = $("#rail");
    let down = false, sx = 0, sl = 0, v = 0, lx = 0, moved = 0;
    rail.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") return; down = true; moved = 0; sx = lx = e.clientX; sl = rail.scrollLeft; v = 0; });
    addEventListener("pointermove", (e) => { if (!down) return; const dx = e.clientX - sx; moved = Math.max(moved, Math.abs(dx)); if (moved > 6) rail.classList.add("is-drag"); rail.scrollLeft = sl - dx; v = e.clientX - lx; lx = e.clientX; });
    addEventListener("pointerup", () => {
      if (!down) return; down = false; rail.classList.remove("is-drag");
      const glide = () => { if (Math.abs(v) < 0.5) return; rail.scrollLeft -= v; v *= 0.92; requestAnimationFrame(glide); };
      if (!reduce) glide();
    });
    rail.addEventListener("click", (e) => { if (moved > 6) { e.preventDefault(); moved = 0; } }, true);
    rail.addEventListener("keydown", (e) => { if (e.key === "ArrowRight") rail.scrollBy({ left: 360, behavior: "smooth" }); if (e.key === "ArrowLeft") rail.scrollBy({ left: -360, behavior: "smooth" }); });
    // Lenis must not hijack the rail's horizontal wheel.
    rail.setAttribute("data-lenis-prevent-wheel", "");
  }

  /* ---------- Services playground ---------- */
  const pg = $("#playground");
  if (pg && window.MarvzPlayground) window.MarvzPlayground.mount(pg);
  if (pg) pg.setAttribute("data-lenis-prevent", "");

  /* ================= Motion lab ================= */
  const PALETTES = [["#ff3831", "#0d0a0a"], ["#ffd21f", "#5b3df5"], ["#0d0a0a", "#19e36b"], ["#fff", "#ff4f9a"], ["#1557ff", "#ffd21f"], ["#ff7a1a", "#fff"]];
  const brand = $("#labBrand");
  if (brand) {
    let pi = 0;
    const remix = () => { pi = (pi + 1) % PALETTES.length; brand.style.setProperty("--b1", PALETTES[pi][0]); brand.style.setProperty("--b2", PALETTES[pi][1]); brand.classList.remove("is-remix"); void brand.offsetWidth; brand.classList.add("is-remix"); track("lab-brand"); };
    brand.addEventListener("click", remix);
    brand.tabIndex = 0;
    brand.setAttribute("role", "button");
    brand.setAttribute("aria-label", "Remix the brand palette");
    brand.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); remix(); } });
  }

  // Kinetic type: weight and width follow the cursor.
  $$("[data-kinetic]").forEach((el) => {
    const text = el.textContent;
    el.textContent = "";
    const sr = document.createElement("span"); sr.className = "sr-jump"; sr.textContent = text; el.appendChild(sr);
    const wrap = document.createElement("span"); wrap.setAttribute("aria-hidden", "true"); el.appendChild(wrap);
    const letters = [...text].map((ch) => { const s = document.createElement("span"); s.className = "kl"; s.textContent = ch === " " ? "\u00a0" : ch; wrap.appendChild(s); return s; });
    const set = (l, e) => { l.style.fontVariationSettings = `"wght" ${Math.round(300 + 500 * e)}, "wdth" ${Math.round(75 + 25 * e)}`; };
    letters.forEach((l) => set(l, 0.3));
    if (reduce) return;
    const stageEl = el.closest(".lc__stage");
    let px = 0, py = 0, activeK = false, raf = 0, t = 0;
    const paint = () => {
      raf = 0;
      letters.forEach((l) => {
        const r = l.getBoundingClientRect();
        const d = Math.hypot(px - (r.left + r.width / 2), py - (r.top + r.height / 2));
        const k = Math.max(0, 1 - d / 180), e = k * k * (3 - 2 * k);
        set(l, e);
        l.style.color = e > 0.6 ? "var(--red-ink)" : "";
      });
    };
    stageEl.addEventListener("pointermove", (e) => { px = e.clientX; py = e.clientY; activeK = true; if (!raf) raf = requestAnimationFrame(paint); });
    stageEl.addEventListener("pointerleave", () => { activeK = false; letters.forEach((l) => (l.style.color = "")); });
    const idle = () => {
      if (!activeK && stageEl.classList.contains("is-on")) {
        t += 0.025;
        letters.forEach((l, i) => set(l, (Math.sin(t * 2 - i * 0.5) + 1) / 2));
      }
      requestAnimationFrame(idle);
    };
    requestAnimationFrame(idle);
  });

  // Goo follows the cursor.
  const gooStage = $("#gooStage"), me = $(".goo__me");
  if (gooStage && me) {
    gooStage.addEventListener("pointermove", (e) => { const r = gooStage.getBoundingClientRect(); me.style.transform = `translate(${e.clientX - r.left - 40}px, ${e.clientY - r.top - 40}px)`; me.classList.add("is-on"); });
    gooStage.addEventListener("pointerleave", () => me.classList.remove("is-on"));
  }

  // Micro-interaction button.
  const mb = $("#microBtn");
  if (mb) {
    mb.addEventListener("click", () => {
      if (mb.dataset.state) { mb.dataset.state = ""; return; }
      mb.dataset.state = "load";
      setTimeout(() => {
        mb.dataset.state = "ok";
        if (!reduce) for (let i = 0; i < 18; i++) {
          const s = document.createElement("i");
          s.className = "confetti";
          s.style.setProperty("--a", `${(360 / 18) * i}deg`);
          s.style.setProperty("--c", PALETTES[i % PALETTES.length][0] === "#fff" ? "#ffd21f" : PALETTES[i % PALETTES.length][0]);
          mb.parentElement.appendChild(s);
          setTimeout(() => s.remove(), 900);
        }
        track("lab-micro");
      }, 900);
    });
  }

  /* ---------- Hide the floating button while the funnel is on screen ---------- */
  const quote = $("#quote");
  if (quote && "IntersectionObserver" in window) {
    new IntersectionObserver((en) => document.body.classList.toggle("at-quote", en[0].isIntersecting), { threshold: 0.2 }).observe(quote);
  }

  $$("[data-year]").forEach((el) => (el.textContent = String(new Date().getFullYear())));
})();
