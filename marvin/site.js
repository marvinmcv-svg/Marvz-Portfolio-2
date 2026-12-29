/* Marvin · shared behaviour for every /marvin/ page:
   mobile menu, nav on scroll, reveals, and the AI receptionist.
   The receptionist asks /api/assistant (Claude) first and answers from marvin/kb.js
   when the server isn't configured or can't be reached, so it always replies. */
import { CATEGORIES, PROJECTS, PRICING, PROCESS, CONTACT, wa } from "./kb.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

$$("[data-year]").forEach((el) => (el.textContent = new Date().getFullYear()));

/* ---------- Mobile menu ---------- */
const burger = $("#burger"), sheet = $("#sheet");
if (burger && sheet) {
  const set = (open) => {
    burger.setAttribute("aria-expanded", String(open));
    burger.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    sheet.hidden = !open;
    document.body.style.overflow = open ? "hidden" : "";
    document.documentElement.classList.toggle("menu-open", open);
  };
  burger.addEventListener("click", () => set(sheet.hidden));
  sheet.addEventListener("click", (e) => { if (e.target.closest("a")) set(false); });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && !sheet.hidden) { set(false); burger.focus(); } });
}

/* ---------- Nav background + hide on scroll (sub pages; home uses GSAP) ---------- */
const nav = $("#nav");
if (nav && !document.body.classList.contains("home")) {
  let last = 0;
  addEventListener("scroll", () => {
    const y = scrollY;
    nav.classList.toggle("is-hidden", y > last && y > 500 && sheet && sheet.hidden);
    last = y;
  }, { passive: true });
}

/* ---------- Reveals ---------- */
const rev = $$(".reveal");
if (rev.length) {
  if ("IntersectionObserver" in window && !reduced) {
    const io = new IntersectionObserver((ents) => ents.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" });
    rev.forEach((el) => io.observe(el));
  } else rev.forEach((el) => el.classList.add("is-in"));
}

/* ================================================================== */
/* AI receptionist                                                     */
/* ================================================================== */

// The AI receptionist lives in its own module so the home page can use it too.
import "./rx.js";
