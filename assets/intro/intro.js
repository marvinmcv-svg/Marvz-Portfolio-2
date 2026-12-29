/* Marvz Studio · loading screen player
   Plays film.js over the home page, then opens onto it.

   - First visit on a device: the whole film (about 12 s). A new visit later: just the logo and
     the line (about 4 s). Same visit, or a link to a section (#quote): nothing.
   - Click, tap, scroll, Esc, Enter or Space skips it. Reduced motion never sees it.
   - marvzstudio.com/?intro always plays the whole film.
   The decision is made in the <head> of index.html, so the page never flashes first. */
(function () {
  "use strict";
  const root = document.documentElement, box = document.getElementById("intro");
  if (!box) return;
  const clear = () => { root.classList.remove("intro-on"); box.remove(); };
  if (!root.classList.contains("intro-on") || !window.MarvzFilm) { clear(); return; }

  let film;
  const canvas = box.querySelector("canvas"), theme = document.querySelector('meta[name="theme-color"]');
  try {
    film = window.MarvzFilm(canvas);
    // Big screens draw at a lower density: the shapes are flat, so nobody can tell, and it stays smooth.
    const fit = () => { const w = innerWidth, h = innerHeight; film.resize(w, h, Math.min(devicePixelRatio || 1, 2, Math.sqrt(3.6e6 / (w * h)))); };
    fit(); addEventListener("resize", fit);
  } catch (e) { clear(); return; }
  window.__introReady = true;

  const T = film.T, short = root.classList.contains("intro-short");
  const themeWas = theme && theme.content;
  if (theme) theme.content = "#181616";
  let t = short ? T.logo - 0.08 : 0, last = 0, leaveAt = short ? T.land + 1.7 : T.out, skipAt = null, open = false;

  // Let the page wake up just before the doors open onto it.
  const reveal = () => {
    if (open) return;
    open = true; root.classList.remove("intro-on"); box.classList.add("is-out");
    if (theme && theme.content === "#181616") theme.content = themeWas;
    window.dispatchEvent(new Event("marvz:intro-out"));
  };
  const skip = () => { if (skipAt === null && !open) { skipAt = t; reveal(); } };
  const onKey = (e) => { if (["Escape", "Enter", " "].includes(e.key)) { e.preventDefault(); skip(); } };
  box.addEventListener("click", skip);
  addEventListener("wheel", skip, { passive: true }); addEventListener("touchmove", skip, { passive: true }); addEventListener("keydown", onKey);
  const done = () => { removeEventListener("wheel", skip); removeEventListener("touchmove", skip); removeEventListener("keydown", onKey); reveal(); box.remove(); };

  requestAnimationFrame(function frame(now) {
    // Real time, but a slow frame while the page loads never skips part of the story.
    t += last ? Math.min(0.05, (now - last) / 1000) : 0; last = now;
    try {
      if (skipAt !== null) {
        film.draw(skipAt, skipAt > leaveAt ? leaveAt : null); film.doors(t - skipAt);
        if (t - skipAt > 0.6) return done();
      } else {
        film.draw(t, t > leaveAt ? leaveAt : null);
        if (t > leaveAt + 0.4) reveal();
        if (t > leaveAt + T.leave) return done();
      }
    } catch (e) { return done(); }
    requestAnimationFrame(frame);
  });
})();
