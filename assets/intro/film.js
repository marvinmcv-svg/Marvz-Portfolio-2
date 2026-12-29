/* Marvz Studio · loading film
   A bot wakes up, the Marvz badge assembles beside it, they fuse, and the new character
   tries on everything the studio makes before landing as the full stop of the closing line.

   Every frame is a pure function of time: film.draw(t) always paints the same picture,
   so the website plays it live and the MP4 is rendered from the very same code.
   Letters come from type.js (outlines, no web font to wait for).

   const film = MarvzFilm(canvas); film.resize(w, h, dpr); film.draw(seconds); */
(function () {
  "use strict";

  /* ---------- Beats, in seconds ---------- */
  const T = {
    wake: 0.4, fly: 0.62, badge: 1.42, dash: 2.02, hit: 2.2,
    evolve: 3.15, step: 0.42, home: 5.67, wink: 5.95, burst: 6.42, ink: 6.62,
    logo: 6.98, hop1: 7.5, hop2: 7.84, hop3: 8.14, land: 8.52,
    out: 11.3, end: 12, leave: 1.05,
  };
  const C = {
    ink: "#181616", cream: "#fffddb", red: "#ff3831", sun: "#ffd21f", sky: "#2cc8ff", candy: "#ff6aa9",
    grape: "#5b3df5", green: "#19e36b", cobalt: "#1557ff", tang: "#ff7a1a", black: "#141010", skin: "#d9996f", white: "#fffef8",
  };

  /* ---------- Maths ---------- */
  const TAU = Math.PI * 2, { sin, cos, exp, abs, min, max, hypot, PI } = Math;
  const cl = (v, a = 0, b = 1) => min(b, max(a, v));
  const mix = (a, b, u) => a + (b - a) * u;
  const seg = (t, a, b) => cl((t - a) / (b - a));
  const outExpo = (u) => (u >= 1 ? 1 : 1 - Math.pow(2, -10 * u));
  const outCubic = (u) => 1 - (1 - u) ** 3;
  const inCubic = (u) => u * u * u;
  const inOut = (u) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);
  const outBack = (u, s = 1.9) => 1 + (s + 1) * (u - 1) ** 3 + s * (u - 1) ** 2;
  // Damped spring from 0 to 1, `t` seconds after it was let go.
  const spring = (t, w = 17, d = 7) => (t <= 0 ? 0 : 1 - exp(-d * t) * (cos(w * t) + (d / w) * sin(w * t)));
  const ring = (t, w = 23, d = 7) => (t < 0 ? 0 : exp(-d * t) * cos(w * t));
  const rnd = (n) => { const x = sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
  // Keyframes: [[time, value], ...], eased between each pair.
  const keys = (t, k, e = inOut) => {
    if (t <= k[0][0]) return k[0][1];
    for (let i = 1; i < k.length; i++) if (t < k[i][0]) return mix(k[i - 1][1], k[i][1], e(seg(t, k[i - 1][0], k[i][0])));
    return k[k.length - 1][1];
  };

  /* ---------- What the character turns into ---------- */
  const SKINS = [
    { id: "globe", bg: C.sun, ear: "#0f45d6", bits: [C.cobalt, C.white, C.red] },        // websites
    { id: "awning", bg: C.sky, ear: "#e02c26", bits: [C.red, C.cream, C.sun] },          // stores
    { id: "chat", bg: C.candy, ear: "#0fbf57", bits: [C.green, C.white, C.sun] },        // AI receptionists
    { id: "disco", bg: C.grape, ear: "#9aa3b5", bits: [C.white, C.candy, C.sky] },       // motion
    { id: "swirl", bg: C.green, ear: "#ff4f9a", bits: ["#ff4f9a", C.white, C.sun] },     // branding
    { id: "aura", bg: C.cream, ear: "#8a5cff", bits: [C.grape, C.candy, C.sky] },        // AI
  ];
  const MARVZ = { id: "marvz", bg: C.red, ear: "#bf7f58", bits: [C.sun, C.cream, C.candy] };
  const PLAIN = { id: "plain" };

  const HAIR = new Path2D("M-.99 .1C-1.09-.72-.64-1.2 .04-1.23C.72-1.25 1.13-.8 1.01 .1C.95-.16 .87-.34 .75-.47C.52-.58 .27-.63 0-.63C-.29-.63-.54-.58-.75-.47C-.87-.34-.95-.15-.99 .1Z");
  const M_FACE = new Path2D("M32 13c13 0 20 8 20 21 0 13-9 22-20 22S12 47 12 34c0-13 7-21 20-21z");
  const M_HAIR = new Path2D("M12 33c-2-15 6-24 20-24 12 0 20 6 21 17-3-5-7-8-12-9-7 3-15 3-22 1-4 3-6 9-7 15z");
  const M_SMILE = new Path2D("M26 45c4 4 8 4 12 0");
  const TYPE = window.MARVZ_TYPE;
  const LOGO = TYPE.logo.map((g) => ({ p: new Path2D(g.d), b: g.b }));
  const WORDS = TYPE.lines.map((l) => l.map((w) => ({ t: w.t, w: w.w, p: new Path2D(w.d) })));
  const LX0 = min(...LOGO.map((g) => g.b[0])), LX1 = max(...LOGO.map((g) => g.b[2])), BASE = 82;

  window.MarvzFilm = function (canvas) {
    const c = canvas.getContext("2d");
    let W = 0, H = 0, D = 1, L = null;

    /* ---------- Layout for this screen ---------- */
    function resize(w, h, dpr = 1) {
      W = w; H = h; D = dpr;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      const tall = h > w * 1.05;
      const R = tall ? min(w * 0.2, h * 0.13) : min(h * 0.16, w * 0.12);
      const logoW = tall ? w * 0.84 : min(w * 0.56, h * 1.02);
      const k = logoW / (LX1 - LX0);
      // Closing lines: two on a wide screen, four short ones on a phone.
      const [a, b] = WORDS;
      const rows = tall
        ? [[a.slice(0, 4), 0.072, 0], [a.slice(4), 0.072, 0], [b.slice(0, 3), 0.103, 1], [b.slice(3), 0.103, 1]].map(([r, s, n]) => ({ r, size: w * s, n }))
        : [{ r: a, size: logoW * 0.05, n: 0 }, { r: b, size: logoW * 0.074, n: 1 }];
      const gap = 27, logoH = 60 * k;
      let blockH = logoH + (tall ? w * 0.13 : logoW * 0.085);
      rows.forEach((r, i) => { r.dy = (blockH += r.size * (i && rows[i - 1].n !== r.n ? 1.42 : i ? 1.14 : 0.8)); });
      const top = h / 2 - blockH / 2;
      const last = rows[rows.length - 1], botR = last.size * (tall ? 0.29 : 0.32);
      const words = [];
      rows.forEach((row, ri) => {
        const s = row.size / 100;
        const width = row.r.reduce((n, wd) => n + wd.w * s, 0) + (row.r.length - 1) * gap * s;
        const extra = row === last ? botR * 3.3 : 0;
        let x = w / 2 - (width + extra) / 2;
        row.r.forEach((wd) => { words.push({ ...wd, x, y: top + row.dy, s, n: row.n, size: row.size }); x += (wd.w + gap) * s; });
        if (row === last) row.end = x - gap * s;
      });
      let n0 = 0, n1 = 0;
      words.forEach((wd) => { wd.i = wd.n ? n1++ : n0++; });
      L = {
        tall, R, k, words, botR, lx: w / 2 - logoW / 2 - LX0 * k, ly: top + logoH - BASE * k,
        dot: { x: last.end + botR * 1.95, y: top + last.dy - botR * 1.28 }, far: hypot(w, h) / 2,
        cx: w / 2, cy: h / 2,
      };
    }

    /* ---------- Small drawing helpers ---------- */
    const disc = (x, y, r, f) => { if (r <= 0) return; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = f; c.fill(); };
    const oval = (x, y, rx, ry, f, rot = 0) => { c.beginPath(); c.ellipse(x, y, max(0, rx), max(0, ry), rot, 0, TAU); if (f) { c.fillStyle = f; c.fill(); } };
    // A circle with a soft, uneven edge, like a drop of paint.
    function blob(r, amt, ph, x = 0, y = 0) {
      c.beginPath();
      for (let i = 0; i <= 72; i++) {
        const a = (i / 72) * TAU, q = r * (1 + amt * (0.5 * sin(3 * a + ph) + 0.32 * sin(5 * a - ph * 1.7) + 0.18 * sin(8 * a + ph * 2.3)));
        i ? c.lineTo(x + cos(a) * q, y + sin(a) * q) : c.moveTo(x + cos(a) * q, y + sin(a) * q);
      }
      c.closePath();
    }
    function star(x, y, r, inner = 0.24, n = 4, rot = 0) {
      c.beginPath();
      for (let i = 0; i < n * 2; i++) { const a = rot + (i / (n * 2)) * TAU, q = i % 2 ? r * inner : r; c.lineTo(x + cos(a) * q, y + sin(a) * q); }
      c.closePath(); c.fill();
    }

    /* ---------- Skins, drawn in ball units (radius 1) ---------- */
    const paint = {
      plain() { c.fillStyle = C.white; c.fillRect(-1.6, -1.6, 3.2, 3.2); },
      marvz() {
        const g = c.createRadialGradient(-0.25, -0.2, 0.1, 0, 0.05, 1.25);
        g.addColorStop(0, "#e9b48e"); g.addColorStop(0.6, "#d3946b"); g.addColorStop(1, "#a8694b");
        c.fillStyle = g; c.fillRect(-1.6, -1.6, 3.2, 3.2);
        oval(-0.6, 0.36, 0.2, 0.11, "rgba(255,90,76,.34)"); oval(0.6, 0.36, 0.2, 0.11, "rgba(255,90,76,.34)");
      },
      globe(t) {
        c.fillStyle = C.cobalt; c.fillRect(-1.6, -1.6, 3.2, 3.2);
        c.strokeStyle = "#fff"; c.lineWidth = 0.055;
        for (let i = 0; i < 8; i++) {
          const a = ((i / 8) * PI + t * 1.5) % PI, x = cos(a);
          c.beginPath(); c.ellipse(0, 0, abs(x), 1, 0, x > 0 ? -PI / 2 : PI / 2, x > 0 ? PI / 2 : PI * 1.5); c.stroke();
        }
        [-0.62, -0.02, 0.58].forEach((y) => { c.beginPath(); c.ellipse(0, y - 0.12, 1.1, 0.2, 0, 0, PI); c.stroke(); });
      },
      awning(t) {
        for (let i = -6; i < 7; i++) {
          const f = (x) => sin(cl(x, -PI / 2, PI / 2)) * 1.2, a = i * 0.36 + ((t * 0.9) % 0.72);
          c.fillStyle = i % 2 ? C.white : C.red; c.fillRect(f(a), -1.6, f(a + 0.36) - f(a) + 0.01, 3.2);
        }
        // Scalloped edge of a shop awning
        c.fillStyle = "rgba(24,10,8,.16)"; c.fillRect(-1.6, 0.62, 3.2, 0.09);
      },
      chat(t) {
        c.fillStyle = "#17c964"; c.fillRect(-1.6, -1.6, 3.2, 3.2);
        [[-0.6, 0.36, 0.46], [-0.24, 0.8, 0.36], [0.86, 0.5, 0.3], [-0.86, -0.12, 0.26]].forEach(([x, y, s], i) => {
          c.save(); c.translate(x, y + 0.04 * sin(t * 6 + i * 2)); c.scale(s, s);
          c.fillStyle = "#fff"; c.beginPath(); c.roundRect(-0.5, -0.36, 1, 0.66, 0.24); c.fill();
          c.beginPath(); c.moveTo(-0.3, 0.2); c.lineTo(-0.36, 0.52); c.lineTo(0, 0.28); c.fill();
          for (let k = -1; k < 2; k++) disc(k * 0.24, -0.03 - 0.07 * max(0, sin(t * 11 - k * 0.9)), 0.075, "#17c964");
          c.restore();
        });
      },
      disco(t) {
        c.fillStyle = "#4b5266"; c.fillRect(-1.6, -1.6, 3.2, 3.2);
        const rows = 9;
        for (let j = 0; j < rows; j++) {
          const p0 = -PI / 2 + (j / rows) * PI, p1 = p0 + PI / rows, y0 = sin(p0), y1 = sin(p1), m = cos((p0 + p1) / 2), n = 11;
          for (let i = 0; i < n; i++) {
            const a0 = -PI / 2 + (((i + t * 2.2) % n) / n) * PI, a1 = a0 + PI / n;
            const x0 = sin(a0) * m, x1 = sin(min(a1, PI / 2)) * m, q = rnd(i * 7 + j * 31 + Math.floor(t * 9) * 3);
            c.fillStyle = q > 0.86 ? "#ffffff" : q > 0.74 ? "#ffb7d6" : q > 0.62 ? "#a9e6ff" : ["#d5dae6", "#aab2c4", "#8891a8"][(i * 3 + j * 5) % 3];
            c.fillRect(x0 + 0.012, y0 * 1.06 + 0.012, x1 - x0 - 0.024, (y1 - y0) * 1.06 - 0.024);
          }
        }
      },
      swirl(t) {
        c.fillStyle = "#fff"; c.fillRect(-1.6, -1.6, 3.2, 3.2);
        c.save(); c.rotate(t * 2.6); c.fillStyle = "#ff4f9a";
        for (let i = 0; i < 7; i++) {
          c.rotate(TAU / 7); c.beginPath(); c.moveTo(0, 0);
          c.quadraticCurveTo(0.62, -0.12, 1.25, 0.72); c.lineTo(0.95, 1.2); c.quadraticCurveTo(0.6, 0.3, 0, 0); c.fill();
        }
        c.restore();
      },
      aura(t) {
        c.fillStyle = "#7a4dff"; c.fillRect(-1.6, -1.6, 3.2, 3.2);
        [["#2cc8ff", 0, 0.75], ["#ff4f9a", 2.1, 0.8], ["#ffd21f", 4.0, 0.86], ["#1557ff", 5.2, 0.7]].forEach(([col, ph, r]) => {
          const a = ph + t * 2.4, x = cos(a) * r, y = sin(a) * r, g = c.createRadialGradient(x, y, 0, x, y, 1.05);
          g.addColorStop(0, col); g.addColorStop(1, col + "00"); c.fillStyle = g; c.fillRect(-1.6, -1.6, 3.2, 3.2);
        });
      },
    };

    /* ---------- The character ---------- */
    function bot(b) {
      const q = b.squash, sx = 1 + q, sy = 1 / (1 + q);
      const hair = b.hair, face = b.scl;
      c.save();
      c.translate(b.x, b.y); c.scale(b.r, b.r); c.rotate(b.roll);
      c.translate(0, q > 0 ? q * 0.25 : 0); c.scale(sx, sy);
      const turn = sin(b.yaw) * 0.12;

      if (hair > 0) {
        const e = 0.2 * min(1, hair), ear = (b.wipe > 0.45 && b.b.ear) || b.a.ear || b.b.ear;
        oval(-0.99 - turn * 0.4, 0.14, e * 0.8, e * 1.15, ear); oval(0.99 - turn * 0.4, 0.14, e * 0.8, e * 1.15, ear);
      }
      // Body: the old skin, with the new one spreading over it from the point of contact.
      c.save();
      blob(1, b.lump, b.t * 7); c.clip();
      (paint[b.a.id] || paint.plain)(b.t);
      if (b.wipe > 0) {
        c.save();
        if (b.wipe < 1) { blob(b.wipe * 2.75, 0.14, b.t * 9, b.fx, b.fy); c.clip(); }
        paint[b.b.id](b.t);
        c.restore();
      }
      // One flat crescent of shade and a highlight keep it a ball, not a disc.
      c.beginPath(); c.rect(-2, -2, 4, 4); c.arc(0.16, -0.17, 1.1, 0, TAU, true); c.fillStyle = "rgba(40,8,20,.17)"; c.fill("evenodd");
      c.restore();

      if (hair > 0.3) {
        c.save();
        c.translate(turn, 0.1); c.rotate(b.hairTilt || 0); c.scale(mix(0.8, 1, min(1, hair)), hair); c.translate(0, -0.1);
        c.fillStyle = C.black; c.fill(HAIR);
        c.save(); c.clip(HAIR); c.lineCap = "round"; c.lineWidth = 0.03; c.strokeStyle = "rgba(255,236,222,.17)";
        for (let i = 0; i < 9; i++) { const x = -0.66 + i * 0.15; c.beginPath(); c.moveTo(x, -0.6); c.quadraticCurveTo(x + 0.06, -0.86, x + 0.22, -1.1 + abs(i - 4) * 0.035); c.stroke(); }
        c.restore(); c.restore();
      }

      // Eyes sit on the sphere, so they slide and narrow as it turns.
      const sep = mix(0.27, 0.42, face), yaw = b.yaw * mix(1, 0.55, face), pit = b.pitch * mix(1, 0.4, face) - 0.06 * face;
      const place = (e, p) => ({ x: sin(yaw + e) * cos(pit + p), y: -sin(pit + p), k: max(0.12, cos(yaw + e)) });
      [-1, 1].forEach((s) => {
        const o = place(s * sep, 0), shut = cl(max(b.blink, s < 0 ? b.wink : 0));
        c.save(); c.translate(o.x, o.y); c.scale(o.k, 1); c.rotate(b.tilt * (1 - face));
        if (face > 0.5 && shut > 0.6) {
          c.beginPath(); c.arc(0, 0.12, 0.2, PI * 1.12, PI * 1.88); c.lineWidth = 0.1; c.lineCap = "round"; c.strokeStyle = C.black; c.stroke();
        } else {
          const open = 1 - shut * 0.86;
          if (face > 0) { oval(0, 0, 0.29 * face, 0.34 * face * open, C.white); }
          const pw = mix(0.17, 0.2, face), ph = 0.38 * open;
          const px = face * cl(sin(b.yaw) * 0.16, -0.1, 0.1), py = -face * cl(sin(b.pitch) * 0.14, -0.08, 0.08);
          c.fillStyle = C.black; c.beginPath(); c.roundRect(px - pw / 2, py - ph / 2, pw, ph, min(pw, ph) / 2); c.fill();
          if (face > 0.5 && open > 0.6) disc(px + 0.035, py - 0.09, 0.036, "#fff");
        }
        c.restore();
        if (face > 0) {
          const w = place(s * sep * 1.02, 0);
          c.save(); c.translate(w.x, w.y - 0.47 - b.brow * 0.09 + shut * 0.05); c.scale(w.k * face, face); c.rotate(s * (0.07 + b.brow * 0.14));
          c.fillStyle = C.black; c.beginPath(); c.roundRect(-0.25, -0.05, 0.5, 0.1, 0.05); c.fill(); c.restore();
        }
      });
      if (face > 0) {
        const x = sin(yaw) * 0.92, y = 0.5 - pit * 0.6, w = 0.27 * face, g = b.grin;
        c.lineCap = "round"; c.lineJoin = "round";
        if (g > 0.08) {
          c.save(); c.beginPath(); c.moveTo(x - w, y - 0.03); c.quadraticCurveTo(x, y + 0.06, x + w, y - 0.03); c.quadraticCurveTo(x + w * 0.7, y + 0.1 + 0.3 * g, x, y + 0.1 + 0.3 * g); c.quadraticCurveTo(x - w * 0.7, y + 0.1 + 0.3 * g, x - w, y - 0.03);
          c.fillStyle = "#5b1d16"; c.fill(); c.clip(); c.fillStyle = "#fff"; c.fillRect(x - w, y - 0.1, w * 2, 0.17); c.restore();
        } else {
          c.beginPath(); c.moveTo(x - w * 0.8, y); c.quadraticCurveTo(x + 0.02, y + 0.17, x + w, y - 0.05); c.lineWidth = 0.075; c.strokeStyle = "#3a130d"; c.stroke();
        }
      }
      c.restore();
    }

    /* ---------- The Marvz badge (same mark as the site header) ---------- */
    function badge(x, y, r, o) {
      c.save(); c.translate(x, y); c.rotate(o.rot || 0); c.scale(o.sx || 1, 1 / (o.sx || 1)); c.scale(r / 32, r / 32); c.translate(-32, -32);
      disc(32, 32, 32, C.red);
      if (o.face > 0) {
        c.translate(32, 36); c.scale(o.face, o.face); c.translate(-32, -36);
        c.fillStyle = C.skin; c.fill(M_FACE); c.fillStyle = C.black; c.fill(M_HAIR);
        [25, 39].forEach((ex) => {
          const op = 1 - (o.blink || 0) * 0.88;
          oval(ex, 35, 4.6, 5.4 * op, "#fff"); if (op > 0.4) disc(ex + (o.look || 0) * 1.6, 35.6, 2.8 * min(1, op + 0.1), "#2a170b");
        });
        c.lineWidth = 2.4; c.lineCap = "round"; c.strokeStyle = "#5b1d16"; c.stroke(M_SMILE);
      }
      c.restore();
    }

    /* ---------- Scene pieces ---------- */
    const place = () => {
      const R = L.R, shift = L.tall ? 0.72 : 0.95;
      return { b0: { x: L.cx - R * shift, y: L.cy }, m0: { x: L.cx + R * (shift + 0.72), y: L.cy - R * 0.42 }, rb: R * 0.66 };
    };
    const BLOBS = [[-2.2, 1.25, 0.0], [2.45, 1.05, 0.07], [-0.55, 1.15, 0.13], [0.75, 1.3, 0.19], [-1.35, 1.2, 0.25]];
    function piece(i, t, P) {
      const [a, d, delay] = BLOBS[i], u = seg(t, T.fly + delay, T.badge + delay * 0.12), e = 1 - (1 - u) ** 2.4;
      const dist = mix(d * L.far * 1.15, P.rb * 0.36, e), ang = a + (1 - e) * 0.9 + e * 0.5;
      return { x: P.m0.x + cos(ang) * dist, y: P.m0.y + sin(ang) * dist, r: P.rb * mix(0.3, 0.6, e), u };
    }
    function assemble(t, P) {
      if (t < T.fly || t > T.hit) return;
      // Sparks shed along each path
      for (let i = 0; i < 90; i++) {
        const born = T.fly + 0.08 + rnd(i) * (T.badge - T.fly + 0.25), age = t - born;
        if (age < 0 || age > 0.75) continue;
        const o = piece(i % 5, min(born, T.badge), P), a = rnd(i + 50) * TAU, v = P.rb * (0.5 + rnd(i + 90) * 1.7) * outCubic(age / 0.75);
        c.globalAlpha = 1 - (age / 0.75) ** 2; c.fillStyle = i % 3 ? C.cream : C.sun;
        star(o.x + cos(a) * v, o.y + sin(a) * v, L.R * (0.03 + 0.06 * rnd(i + 7)) * (1 - age), 0.22, 4, 0);
      }
      c.globalAlpha = 1;
      if (t < T.badge + 0.16) for (let i = 0; i < 5; i++) {
        const o = piece(i, t, P); if (o.u <= 0) continue;
        const g = c.createRadialGradient(o.x, o.y, o.r * 0.4, o.x, o.y, o.r * 2.3);
        g.addColorStop(0, "rgba(255,56,49,.55)"); g.addColorStop(1, "rgba(255,56,49,0)"); c.fillStyle = g; c.fillRect(o.x - o.r * 2.4, o.y - o.r * 2.4, o.r * 4.8, o.r * 4.8);
        blob(o.r, 0.16, t * 6 + i * 2, o.x, o.y); c.fillStyle = C.red; c.fill();
      }
      const s = spring(t - T.badge, 19, 8), face = spring(t - T.badge - 0.1, 18, 8);
      if (s <= 0) return;
      const pull = inOut(seg(t, T.dash - 0.2, T.dash)), go = inCubic(seg(t, T.dash, T.hit));
      const bob = sin((t - T.badge) * 5) * P.rb * 0.05;
      const x = mix(P.m0.x + pull * P.rb * 0.5, P.b0.x + L.R * 0.55, go), y = mix(P.m0.y + bob - pull * P.rb * 0.12, P.b0.y - L.R * 0.1, go);
      badge(x, y, P.rb * s * mix(1, 0.72, go), { face, look: -1, blink: sin(PI * seg(t, 1.74, 1.88)), sx: 1 - pull * 0.1 * (1 - go) + 0.3 * sin(go * PI), rot: pull * 0.16 * (1 - go) - go * 0.25 });
    }
    function burstBits(t, t0, x, y, r, cols, seed, n = 14) {
      const u = (t - t0) / 0.72; if (u <= 0 || u >= 1) return;
      const e = outExpo(u);
      for (let i = 0; i < n; i++) {
        const a = ((i + rnd(seed + i) * 0.7) / n) * TAU, d = r * mix(0.9, 1.9 + rnd(seed + i * 3) * 1.3, e), s = r * (0.07 + 0.1 * rnd(seed + i * 5)) * (1 - inCubic(u));
        const px = x + cos(a) * d, py = y + sin(a) * d + r * 0.5 * u * u;
        c.fillStyle = cols[i % cols.length];
        c.save(); c.translate(px, py); c.rotate(a + u * 4 * (rnd(seed + i) - 0.5));
        if (i % 4 === 0) star(0, 0, s * 1.7, 0.38, 4); else if (i % 4 === 1) disc(0, 0, s * 0.8, c.fillStyle);
        else if (i % 4 === 2) { c.beginPath(); c.roundRect(-s * 1.3, -s * 0.4, s * 2.6, s * 0.8, s * 0.4); c.fill(); }
        else { c.beginPath(); c.arc(0, 0, s, 0, TAU); c.lineWidth = s * 0.55; c.strokeStyle = c.fillStyle; c.stroke(); }
        c.restore();
      }
    }

    /* ---------- The character's performance ---------- */
    function acting(t) {
      const P = place(), n = SKINS.length;
      const b = { t, a: PLAIN, b: PLAIN, wipe: 0, fx: 0.9, fy: -0.2, lump: 0.012, squash: 0, hair: 0, scl: 0, roll: 0, tilt: -0.5, yaw: 0, pitch: 0, blink: 0, wink: 0, brow: 0, grin: 0 };
      const grow = outBack(seg(t, 0, 0.42), 2.2);
      b.r = L.R * max(0, grow); b.x = P.b0.x; b.y = P.b0.y;
      b.x = mix(L.cx, P.b0.x, inOut(seg(t, 0.62, 1.15)));
      b.squash += 0.16 * ring(t - 0.12, 21, 7);

      // Wakes, looks left, then follows the pieces until they are a face.
      b.yaw = keys(t, [[0.4, 0.1], [0.5, -0.5], [0.68, -0.5], [0.84, 0.42], [1.42, 0.62], [2.0, 0.62], [2.12, 0.78], [2.2, 0.78], [2.42, 0], [3.1, 0]]);
      b.pitch = keys(t, [[0.4, 0], [0.5, 0.22], [0.7, 0.3], [0.95, -0.1], [1.2, 0.42], [1.42, 0.3], [2.2, 0.26], [2.42, 0.02]]);
      b.blink = max(1 - seg(t, 0.36, 0.44), sin(PI * seg(t, 0.68, 0.8)), sin(PI * seg(t, 1.54, 1.66)));
      b.squash += -0.07 * ring(t - 1.5, 20, 7) + 0.07 * inOut(seg(t, 2.0, 2.18)) * (t < T.hit ? 1 : 0);
      if (t < T.hit) return b;

      // Fusion
      const h = t - T.hit;
      b.a = PLAIN; b.b = MARVZ; b.wipe = outCubic(seg(h, 0, 0.42));
      b.squash += -0.3 * ring(h, 21, 5.6); b.lump += 0.13 * exp(-4.5 * h);
      b.hair = spring(h - 0.12, 17, 5.5); b.scl = cl(spring(h - 0.16, 18, 8), 0, 1.15);
      b.x = mix(P.b0.x - L.R * 0.5 * sin(PI * seg(h, 0, 0.3)), L.cx, spring(h - 0.08, 9, 7));
      b.r = L.R * mix(1, 1.42, spring(h - 0.05, 10, 7));
      b.y = L.cy + L.R * 0.12 * spring(h, 9, 7);
      b.roll = 0.22 * ring(h, 12, 4); b.hairTilt = -0.12 * ring(h - 0.12, 15, 4);
      b.tilt = -0.5 * (1 - b.scl);
      b.blink = sin(PI * seg(h, 0, 0.26)); b.brow = keys(t, [[2.36, 0], [2.5, 1], [2.86, 0.8], [3.0, 0]]);
      b.grin = keys(t, [[2.42, 0], [2.58, 1], [2.92, 1], [3.05, 0]]);

      // Evolution: one new skin per beat, each a small jump with its own twist.
      if (t >= T.evolve - 0.12) {
        const f = (t - T.evolve) / T.step, i = min(n, Math.floor(f)), into = t - T.evolve - max(0, i) * T.step;
        const look = [[0.7, 0.2], [-0.65, 0.1], [0.55, -0.25], [-0.5, 0.35], [0.7, 0.05], [-0.6, 0.25], [0, 0]];
        if (f >= 0) {
          b.a = i ? SKINS[i - 1] : MARVZ; b.b = i < n ? SKINS[i] : MARVZ;
          b.wipe = outCubic(seg(into, 0, 0.24));
          const d = i % 2 ? -1 : 1; b.fx = d * -0.95; b.fy = [0.5, -0.7, 0.2, 0.8, -0.4, 0.6, -0.2][i];
          b.squash += (i % 2 ? -0.2 : 0.2) * ring(into, 19, 7); b.lump += 0.07 * exp(-8 * into);
          const prev = look[max(0, i - 1)], now = look[i], u = outBack(seg(into, 0, 0.26), 1.4);
          b.yaw = mix(i ? prev[0] : 0, now[0], u); b.pitch = mix(i ? prev[1] : 0, now[1], u);
          b.roll = mix(i ? -d * 0.13 : 0, i < n ? d * 0.13 : 0, u); b.hairTilt = -d * 0.13 * ring(into, 17, 6);
          b.y -= L.R * (i < n ? 0.2 : 0.34) * sin(PI * seg(into, 0.02, 0.3)) ;
          b.brow = 0.8 * exp(-5 * into); b.grin = i < n ? cl(1 - into * 3) * 0.7 : 0;
          b.blink = i % 2 ? sin(PI * seg(into, 0, 0.16)) : 0;
        } else b.squash += 0.1 * inOut(seg(t, T.evolve - 0.12, T.evolve));
      }
      // Wink, then wind up and burst.
      b.wink = seg(t, T.wink, T.wink + 0.06) * (1 - seg(t, T.wink + 0.27, T.wink + 0.35));
      if (t > T.wink) { b.grin = keys(t, [[T.wink, 0], [T.wink + 0.1, 0.9]]); b.roll += -0.1 * b.wink; b.brow = b.wink * 0.6; }
      b.r *= 1 - 0.13 * inOut(seg(t, T.burst - 0.15, T.burst)) + 0.35 * outCubic(seg(t, T.burst, T.burst + 0.25));
      b.squash += 0.1 * inOut(seg(t, T.burst - 0.15, T.burst)) * (t < T.burst ? 1 : 0);
      return b;
    }

    /* ---------- Backdrop: each beat floods the screen from the character ---------- */
    function flood(x, y, u, col, amt = 0.1, ph = 0) {
      if (u <= 0) return;
      if (u >= 1) { c.fillStyle = col; c.fillRect(0, 0, W, H); return; }
      blob(L.far * 1.32 * u, amt * (1 - u), ph, x, y); c.fillStyle = col; c.fill();
    }
    function backdrop(t, b) {
      c.fillStyle = C.ink; c.fillRect(0, 0, W, H);
      if (t < T.hit || t > T.logo + 0.05) return;
      const P = place();
      if (t < T.evolve) { const u = outCubic(seg(t, T.hit, T.hit + 0.55)); flood(P.b0.x + L.R * 0.6, P.b0.y, u * 1.02, C.sun, 0.2, t * 4); flood(P.b0.x + L.R * 0.6, P.b0.y, outCubic(seg(t, T.hit + 0.06, T.hit + 0.62)), C.red, 0.2, t * 3); return; }
      const i = min(SKINS.length, Math.floor((t - T.evolve) / T.step)), into = t - T.evolve - i * T.step;
      const bg = (k) => (k < 0 || k >= SKINS.length ? C.red : SKINS[k].bg);
      c.fillStyle = bg(i - 1); c.fillRect(0, 0, W, H);
      const u = outCubic(seg(into, 0.02, 0.36));
      flood(b.x, b.y, u, bg(i), 0.16, t * 3);
    }

    /* ---------- Logo and closing line ---------- */
    const hops = () => {
      const g = (i) => ({ x: L.lx + ((LOGO[i].b[0] + LOGO[i].b[2]) / 2) * L.k, y: L.ly + LOGO[i].b[1] * L.k });
      const r = L.botR * 1.28, v = g(3), u = g(7), o = g(10), at = (p, m) => ({ x: p.x, y: p.y - r * m * 0.98 });
      return [[T.hop1 - 0.42, T.hop1, { x: v.x - W * 0.1, y: -r * 3 }, at(v, 1.35), 0, 3], [T.hop1, T.hop2, at(v, 1.35), at(u, 1.3), 0.2, 7], [T.hop2, T.hop3, at(u, 1.3), at(o, 1.2), 0.15, 10], [T.hop3, T.land, at(o, 1.2), L.dot, 0.15, -1]];
    };
    function ending(t) {
      if (t < T.logo) return;
      LOGO.forEach((g, i) => {
        const u = seg(t, T.logo + i * 0.032, T.logo + i * 0.032 + 0.6); if (u <= 0) return;
        const e = outExpo(u);
        let dip = 0; hops().forEach((h) => { const near = h[5] < 0 ? 0 : max(0, 1 - abs(h[5] - i) * 0.55); if (t > h[1]) dip += near * 9 * exp(-8 * (t - h[1])) * sin(24 * (t - h[1])); });
        c.save(); c.translate(L.lx, L.ly); c.scale(L.k, L.k);
        c.beginPath(); c.rect(-40, -20, 620, 104.5 + (dip > 0 ? dip : 0)); c.clip();
        c.translate(0, (1 - e) * 74 + dip); c.fillStyle = C.cream; c.fill(g.p); c.restore();
      });
      L.words.forEach((w) => {
        const t0 = (w.n ? T.hop2 - 0.02 : T.hop1 - 0.02) + w.i * 0.055, u = seg(t, t0, t0 + 0.55); if (u <= 0) return;
        c.save(); c.beginPath(); c.rect(w.x - w.size, w.y - w.size * 1.02, w.w * w.s + w.size * 2, w.size * 1.34); c.clip();
        let nudge = 0; if (w.t === "convert" && t > T.land) nudge = -exp(-8 * (t - T.land)) * sin(22 * (t - T.land)) * w.size * 0.1;
        c.translate(w.x + nudge, w.y + (1 - outExpo(u)) * w.size * 1.25); c.scale(w.s, w.s);
        const red = w.t === "convert" && t > T.land + 0.4;
        c.fillStyle = red ? "#ff4a43" : w.n ? C.cream : "rgba(255,253,219,.66)"; c.fill(w.p);
        // "convert" takes the brand red from the character as it lands beside it.
        if (w.t === "convert" && t > T.land && !red) { c.beginPath(); c.rect(w.w * (1 - outCubic(seg(t, T.land, T.land + 0.4))) - 4, -110, w.w + 30, 150); c.clip(); c.fillStyle = "#ff4a43"; c.fill(w.p); }
        c.restore();
      });
    }
    function fullStop(t, leaveAt) {
      const HS = hops(); if (t < HS[0][0]) return null;
      const b = { t, a: MARVZ, b: MARVZ, wipe: 0, lump: 0, squash: 0, hair: 1, scl: 1, roll: 0, tilt: 0, yaw: 0.4, pitch: -0.2, blink: 0, wink: 0, brow: 0.4, grin: 0.8, hairTilt: 0 };
      const h = HS.find((q) => t < q[1]) || HS[3], u = seg(t, h[0], h[1]), i = HS.indexOf(h);
      const size = [1.35, 1.3, 1.2, 1][i], prev = [1.35, 1.35, 1.3, 1.2][i];
      b.r = L.botR * mix(prev, size, u);
      b.x = mix(h[2].x, h[3].x, u);
      b.y = i === 0 ? mix(h[2].y, h[3].y, u * u) : i === 3 ? mix(h[2].y, h[3].y, u * u * 1.55 - 0.55 * u) : mix(h[2].y, h[3].y, u) - 4 * u * (1 - u) * H * h[4] * 0.55;
      if (i === 3 && L.tall) b.x += sin(PI * u) * W * 0.1; // round the short lines on a phone
      b.roll = i ? sin(u * PI) * 0.35 : 0.2 * (1 - u);
      HS.forEach((q, j) => { if (t >= q[1]) b.squash += (j === 3 ? 0.36 : 0.26) * ring(t - q[1], 24, j === 3 ? 6 : 9); });
      if (u < 1) b.squash -= 0.12 * sin(u * PI);
      if (t >= T.land) {
        const s = t - T.land;
        b.y = L.dot.y - L.botR * 0.75 * abs(sin(PI * seg(s, 0.04, 0.32))) * (s < 0.32 ? 1 : 0); b.x = L.dot.x;
        // Settles, reads the line, looks at you, winks.
        b.yaw = keys(t, [[T.land + 0.1, 0.3], [T.land + 0.45, -0.75], [T.land + 1.25, -0.75], [T.land + 1.5, 0]]);
        b.pitch = keys(t, [[T.land + 0.1, 0], [T.land + 0.45, 0.35], [T.land + 1.25, 0.35], [T.land + 1.5, 0]]);
        b.brow = keys(t, [[T.land + 0.3, 0.4], [T.land + 0.6, 0]]); b.grin = keys(t, [[T.land + 0.3, 0.8], [T.land + 0.6, 0], [T.land + 1.75, 0], [T.land + 1.9, 0.9], [T.land + 2.5, 0.9], [T.land + 2.7, 0]]);
        b.blink = max(sin(PI * seg(s, 0.82, 0.95)), sin(PI * seg(s, 3.1, 3.24))); b.wink = seg(s, 1.8, 1.86) * (1 - seg(s, 2.12, 2.2));
        b.roll = -0.12 * b.wink;
      }
      b.halo = 1.36;
      if (leaveAt != null && t > leaveAt) {
        const s = t - leaveAt, k = seg(s, 0.14, 0.52), e = inOut(k);
        b.squash = s < 0.14 ? 0.24 * inOut(s / 0.14) : -0.16 * sin(PI * k); b.blink = b.wink = 0; b.yaw = 0; b.pitch = 0; b.grin = 0.9; b.brow = 0.5;
        b.x = mix(L.dot.x, L.cx, e); b.y = mix(L.dot.y, L.cy, e) - sin(PI * k) * H * 0.1; b.r = mix(L.botR, L.R * 0.9, e); b.roll = -TAU * e;
      }
      return b;
    }

    function draw(t, leaveAt = null) {
      c.setTransform(D, 0, 0, D, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = "source-over";
      if (t < T.logo) {
        const b = acting(t);
        // The hit shakes the frame for a few frames.
        const k = t > T.hit ? L.R * 0.1 * exp(-13 * (t - T.hit)) : 0;
        backdrop(t, b);
        c.save(); c.translate(k * sin(t * 90), k * cos(t * 77));
        assemble(t, place());
        const P = place();
        burstBits(t, T.hit, P.b0.x + L.R * 0.5, P.b0.y, L.R * 1.3, MARVZ.bits, 3, 22);
        for (let i = 0; i <= SKINS.length; i++) burstBits(t, T.evolve + i * T.step, L.cx, L.cy, L.R * 1.42, (SKINS[i] || MARVZ).bits, 40 + i * 17);
        if (t > T.burst) { // Rays
          const u = seg(t, T.burst, T.burst + 0.34), cols = [C.sun, C.cream, C.candy, C.sky, C.green, C.grape, C.tang];
          for (let i = 0; i < 42; i++) {
            const a = ((i + 0.5 * rnd(i)) / 42) * TAU, r1 = mix(L.R, L.far * 1.4, outCubic(cl(u * (0.8 + rnd(i + 5) * 0.5)))), r0 = mix(L.R * 0.8, L.far * 0.5, inCubic(u)), w = 0.012 + 0.03 * rnd(i + 9);
            c.fillStyle = cols[i % 7]; c.beginPath(); c.moveTo(b.x + cos(a) * r0, b.y + sin(a) * r0); c.lineTo(b.x + cos(a - w) * r1, b.y + sin(a - w) * r1); c.lineTo(b.x + cos(a + w) * r1, b.y + sin(a + w) * r1); c.fill();
          }
        }
        if (b.r > 0) bot(b);
        c.restore();
        [C.sun, C.candy, C.sky, C.green, C.red, C.ink].forEach((col, i) => { const s = T.burst + 0.1 + i * 0.045; flood(b.x, b.y, seg(t, s, s + 0.36) ** 2.2, col, 0.06, i * 2 + t * 3); });
        return;
      }
      c.fillStyle = C.ink; c.fillRect(0, 0, W, H);
      const b = fullStop(t, leaveAt), s = leaveAt == null ? 0 : t - leaveAt;
      if (s > 0) c.globalAlpha = 1 - seg(s, 0.3, 0.55);
      ending(t); c.globalAlpha = 1;
      const ls = t - T.land;
      if (b && ls > 0 && ls < 0.6) { const u = outExpo(ls / 0.6); c.beginPath(); c.arc(L.dot.x, L.dot.y, L.botR * mix(1.3, 3.6, u), 0, TAU); c.lineWidth = L.botR * 0.3 * (1 - u); c.strokeStyle = C.red; c.stroke(); burstBits(t, T.land, L.dot.x, L.dot.y, L.botR * 1.2, [C.sun, C.red, C.cream], 9, 10); }
      if (b) { disc(b.x, b.y, b.r * b.halo * (1 + b.squash * 0.25), C.red); bot(b); }
      if (s > 0.46) doors(s - 0.46);
    }

    // The way out: colour opens from the middle, then the page itself. Also used by "Skip",
    // on top of whatever frame is showing. Done after 0.59 s.
    function doors(s) {
      const g = (d) => L.far * 1.32 * inOut(seg(s, d, d + 0.45));
      c.setTransform(D, 0, 0, D, 0, 0);
      blob(g(0), 0.04, 1, L.cx, L.cy); c.fillStyle = C.red; c.fill();
      blob(g(0.06), 0.05, 3, L.cx, L.cy); c.fillStyle = C.sun; c.fill();
      c.globalCompositeOperation = "destination-out"; blob(g(0.14), 0.06, 5, L.cx, L.cy); c.fill();
      c.globalCompositeOperation = "source-over";
    }

    return { resize, draw, doors, T };
  };
})();
