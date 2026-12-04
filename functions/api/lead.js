/* Cloudflare Pages Function · POST /api/lead
   Saves a Revenue Leak Scan lead and (optionally) emails the visitor their report
   and you a notification.

   Settings (Cloudflare dashboard → Workers & Pages → this project → Settings):
     Bindings  → D1 database, variable name DB  (table: migrations/0001_leads.sql)
     Variables → RESEND_API_KEY (secret)  optional: sends the emails through resend.com
                 LEAD_FROM    e.g. "Marvz Studio <scan@marvzstudio.com>" (a domain verified in Resend)
                 LEAD_NOTIFY  the address that gets a message for every new lead
   Without DB the lead is not stored (the page tells the visitor to keep their link).
   Without RESEND_API_KEY + LEAD_FROM no email is sent. Neither stops the scan. */

const MAX_BODY = 24 * 1024;
const PER_HOUR = 6; // leads from one connection per hour

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
});
const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/;
const ONE_OF = (v, list, d = "") => (list.includes(v) ? v : d);

async function sha256(s) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function clean(body, origin) {
  const c = body.contact || {}, q = body.qual || {}, r = body.result || {}, m = body.money || {}, a = body.answers || {};
  const report = str(body.reportUrl, 1500);
  return {
    lang: ONE_OF(body.lang, ["en", "es"], "en"),
    market: str(body.market, 4), currency: str(body.currency, 4),
    headline: Math.max(0, Math.min(9, Math.round(num(body.headline)))),
    source: str(body.source, 40),
    name: str(c.name, 80), business: str(c.business, 120), email: str(c.email, 160).toLowerCase(),
    whatsapp: str(c.whatsapp, 40), website: str(c.website, 300),
    sector: str(a.sector, 20),
    answers: JSON.stringify(Object.fromEntries(Object.entries(a).filter(([k]) => /^[a-z]{2,10}$/.test(k)).map(([k, v]) => [k, typeof v === "number" ? v : str(String(v), 300)]))),
    speed_score: body.speed && Number.isFinite(body.speed.score) ? Math.round(body.speed.score) : null,
    revenue: Math.round(num(r.revenue)), leak: Math.round(num(r.leak)), fixed: Math.round(num(r.fixed)),
    leaks: JSON.stringify((Array.isArray(r.leaks) ? r.leaks : []).slice(0, 8).map((l) => ({ id: str(l.id, 10), amount: Math.round(num(l.amount)) }))),
    budget: ONE_OF(q.budget, ["under", "presence", "fullhouse", "flagship"]),
    authority: ONE_OF(q.authority, ["me", "shared", "research"]),
    timeline: ONE_OF(q.timeline, ["now", "soon", "later", "curious"]),
    qualified: body.qualified === true ? 1 : 0,
    recommended: ONE_OF(body.recommended, ["presence", "fullhouse", "flagship"]),
    package: str(body.package, 40),
    // Display strings for the emails (already formatted in the visitor's currency).
    m: { leak: str(m.leak, 40), year: str(m.year, 40), fixed: str(m.fixed, 40), now: str(m.now, 40), leaks: (Array.isArray(m.leaks) ? m.leaks : []).slice(0, 6).map((x) => str(x, 120)) },
    // Only links back to this site go in an email.
    report_url: report.startsWith(origin + "/scan/") ? report : "",
  };
}

const COPY = {
  en: {
    subject: (leak) => `Your Leak Scan: about ${leak} a month`,
    hi: (n) => `Hi ${n},`,
    intro: (leak, year) => `Here's your Revenue Leak Scan. Your website may be costing you about <b>${leak}</b> a month. Closing just half of that is worth about <b>${year}</b> a year.`,
    leaks: "Your leaks, biggest first:", open: "Open your full report", reply: "Questions? Just reply to this email or message me on WhatsApp.",
    sign: "Marvz · Marvz Studio", why: "You're getting this because you ran the scan on marvzstudio.com. Reply “stop” and I won't email you again.",
  },
  es: {
    subject: (leak) => `Tu Escaneo de Fugas: unos ${leak} al mes`,
    hi: (n) => `Hola ${n}:`,
    intro: (leak, year) => `Aquí está tu Escaneo de Fugas. Tu web podría estar costándote unos <b>${leak}</b> al mes. Cerrar solo la mitad de eso vale unos <b>${year}</b> al año.`,
    leaks: "Tus fugas, de mayor a menor:", open: "Abrir tu reporte completo", reply: "¿Preguntas? Responde este correo o escríbeme por WhatsApp.",
    sign: "Marvz · Marvz Studio", why: "Recibes esto porque hiciste el escaneo en marvzstudio.com. Responde “stop” y no te escribo más.",
  },
};

export function visitorEmail(L) {
  const T = COPY[L.lang];
  const html = `<div style="font-family:Helvetica,Arial,sans-serif;font-size:16px;line-height:1.5;color:#181616;max-width:560px">
<p>${esc(T.hi(L.name))}</p>
<p>${T.intro(esc(L.m.leak), esc(L.m.year))}</p>
${L.m.leaks.length ? `<p>${esc(T.leaks)}</p><ul>${L.m.leaks.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
${L.report_url ? `<p><a href="${esc(L.report_url)}" style="display:inline-block;background:#ff3831;color:#181616;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:600">${esc(T.open)} →</a></p>` : ""}
<p>${esc(T.reply)}</p><p>${esc(T.sign)}</p>
<p style="color:#777;font-size:12px">${esc(T.why)}</p></div>`;
  return { subject: T.subject(L.m.leak), html };
}

export function ownerEmail(L) {
  const rows = [
    ["Qualified", L.qualified ? "YES" : "no"], ["Name", L.name], ["Business", L.business], ["Email", L.email], ["WhatsApp", L.whatsapp],
    ["Website", L.website], ["Sector", L.sector], ["Market", `${L.market} (${L.currency})`], ["Leak / month", L.m.leak], ["Revenue / month", L.m.now],
    ["Recommended", L.package], ["Budget", L.budget], ["Decides", L.authority], ["Timeline", L.timeline], ["Speed score", L.speed_score == null ? "-" : L.speed_score],
    ["Headline", L.headline], ["Source", L.source], ["Language", L.lang],
  ];
  return {
    subject: `${L.qualified ? "🔥 Qualified lead" : "New lead"}: ${L.business || L.name} · ${L.m.leak}/mo`,
    html: `<table style="font-family:Helvetica,Arial,sans-serif;font-size:14px">${rows.map(([k, v]) => `<tr><td style="color:#777;padding:2px 12px 2px 0">${esc(k)}</td><td>${esc(v)}</td></tr>`).join("")}</table>
${L.m.leaks.length ? `<ul>${L.m.leaks.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}${L.report_url ? `<p><a href="${esc(L.report_url)}">Open the report</a></p>` : ""}`,
  };
}

async function send(env, to, mail, replyTo) {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ from: env.LEAD_FROM, to: [to], subject: mail.subject, html: mail.html, ...(replyTo ? { reply_to: replyTo } : {}) }),
  });
  return r.ok;
}

export async function onRequestPost({ request, env, waitUntil }) {
  const len = Number(request.headers.get("content-length") || 0);
  if (len > MAX_BODY) return json({ ok: false, error: "too_large" }, 413);
  let body;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY) return json({ ok: false, error: "too_large" }, 413);
    body = JSON.parse(text);
  } catch (e) { return json({ ok: false, error: "bad_json" }, 400); }
  if (!body || typeof body !== "object") return json({ ok: false, error: "bad_json" }, 400);

  // Honeypot: bots fill the hidden field. Answer like a success and keep nothing.
  if (str(body.hp, 200)) return json({ ok: true, stored: false, emailed: false });

  const origin = new URL(request.url).origin;
  const L = clean(body, origin);
  if (!L.name || !EMAIL.test(L.email)) return json({ ok: false, error: "invalid" }, 422);

  const ipHash = await sha256((request.headers.get("cf-connecting-ip") || "") + (env.LEAD_SALT || "marvz"));
  let stored = false;
  if (env.DB) {
    const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM leads WHERE ip_hash = ?1 AND created_at > datetime('now', '-1 hour')").bind(ipHash).first();
    if (recent && recent.n >= PER_HOUR) return json({ ok: false, error: "rate_limited" }, 429);
    await env.DB.prepare(`INSERT INTO leads (lang, market, currency, headline, source, name, business, email, whatsapp, website, sector, answers,
      speed_score, revenue, leak, fixed, leaks, budget, authority, timeline, qualified, recommended, report_url, ip_hash, country, user_agent)
      VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23, ?24, ?25, ?26)`)
      .bind(L.lang, L.market, L.currency, L.headline, L.source, L.name, L.business, L.email, L.whatsapp, L.website, L.sector, L.answers,
        L.speed_score, L.revenue, L.leak, L.fixed, L.leaks, L.budget, L.authority, L.timeline, L.qualified, L.recommended, L.report_url, ipHash,
        (request.cf && request.cf.country) || "", str(request.headers.get("user-agent") || "", 200))
      .run();
    stored = true;
  }

  let emailed = false;
  if (env.RESEND_API_KEY && env.LEAD_FROM) {
    try { emailed = await send(env, L.email, visitorEmail(L), env.LEAD_NOTIFY); } catch (e) {}
    if (env.LEAD_NOTIFY) {
      const p = send(env, env.LEAD_NOTIFY, ownerEmail(L), L.email).catch(() => {});
      if (waitUntil) waitUntil(p); else await p;
    }
  }
  return json({ ok: true, stored, emailed });
}
