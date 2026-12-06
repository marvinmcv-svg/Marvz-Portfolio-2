/* Cloudflare Pages Function · POST /api/lead
   Saves a Revenue Leak Scan lead and, when email is configured, notifies the studio.
   A confirmation to the visitor is sent only after Turnstile succeeds, the lead is
   stored, and that address is still under the daily cap (so the form cannot be used
   to email arbitrary people).

   Settings (Cloudflare dashboard → Workers & Pages → this project → Settings):
     Bindings  → D1 database, variable name DB
                 tables: migrations/0001_leads.sql and migrations/0002_rate_limits.sql
     Variables → TURNSTILE_SITE_KEY   public site key (the widget reads it from GET /api/lead)
                 TURNSTILE_SECRET_KEY secret. Required. If it is missing the function
                                      stores nothing and sends no email (503).
                 TURNSTILE_HOSTNAMES  optional comma-separated extra hostnames.
                                      localhost and 127.0.0.1 are ignored.
                 RESEND_API_KEY       secret, optional. Sends mail through resend.com
                 LEAD_FROM            e.g. "Marvz Studio <scan@marvzstudio.com>"
                 LEAD_NOTIFY          the studio address. Not a visitor-supplied address.
                 LEAD_DAILY_CAP       optional, default 100 accepted leads per 24h (max 1000)
                 LEAD_VISITOR_EMAIL_PER_DAY
                                      optional, default 1 confirmation per address per 24h
                                      (max 3). Set to 0 to never email the visitor.
                 LEAD_SALT            optional. Mixed into the IP hash.

   Without the Turnstile secret, nothing is stored and no email is sent.
   Without DB the lead is not stored and no email is sent (the cap cannot be enforced).
   The scan still shows the report in the browser either way. */

const MAX_BODY = 24 * 1024;
const PER_HOUR = 6;
const DAILY_CAP_DEFAULT = 100;
const VISITOR_EMAIL_DEFAULT = 1;
const TURNSTILE_ACTION = "lead";
const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const DEFAULT_HOSTS = ["marvzstudio.com", "www.marvzstudio.com", "marvzstudio.co.uk", "www.marvzstudio.co.uk"];
const SITE_KEY_RE = /^[0-9A-Za-z_-]{10,128}$/;
const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/;
const CTRL = /[\u0000-\u001F\u007F]/;

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
});
const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ONE_OF = (v, list, d = "") => (list.includes(v) ? v : d);

function clampInt(raw, fallback, max) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(Math.floor(n), max);
}

function dailyCap(env) {
  return clampInt(env.LEAD_DAILY_CAP, DAILY_CAP_DEFAULT, 1000);
}

// 0 is meaningful: never send the visitor confirmation. Anything else clamps to 1–3.
function visitorEmailCap(env) {
  if (env.LEAD_VISITOR_EMAIL_PER_DAY == null || env.LEAD_VISITOR_EMAIL_PER_DAY === "") return VISITOR_EMAIL_DEFAULT;
  const n = Number(env.LEAD_VISITOR_EMAIL_PER_DAY);
  if (!Number.isFinite(n) || n < 0) return VISITOR_EMAIL_DEFAULT;
  return Math.min(Math.floor(n), 3);
}

function safeHostname(h) {
  if (!h || h.length > 253 || !h.includes(".")) return false;
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal")) return false;
  if (/^[\d.]+$/.test(h) || h.includes(":") || h.includes("[") || h.includes("]")) return false;
  if (!/^[a-z0-9.-]+$/.test(h) || h.startsWith(".") || h.endsWith(".") || h.includes("..")) return false;
  return true;
}

export function turnstileHostnames(env) {
  const extra = String((env && env.TURNSTILE_HOSTNAMES) || "")
    .split(",")
    .map((h) => h.trim().toLowerCase().replace(/\.$/, ""))
    .filter(safeHostname);
  return new Set([...DEFAULT_HOSTS, ...extra]);
}

async function sha256(s) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function overLimit(v, max) {
  if (v == null || v === "") return false;
  return typeof v !== "string" || v.length > max;
}

// Reject oversized fields instead of silently truncating the ones that are stored or mailed.
export function sizeError(body) {
  const c = body.contact && typeof body.contact === "object" ? body.contact : {};
  const fields = [
    [c.name, 80], [c.business, 120], [c.email, 160], [c.whatsapp, 40], [c.website, 300],
    [body.source, 40], [body.market, 4], [body.currency, 4], [body.package, 40], [body.reportUrl, 1500],
  ];
  if (fields.some(([v, max]) => overLimit(v, max))) return true;
  const token = body["cf-turnstile-response"];
  if (token != null && (typeof token !== "string" || token.length > 2048)) return true;
  const m = body.money;
  if (m != null) {
    if (typeof m !== "object" || Array.isArray(m)) return true;
    if (["leak", "year", "fixed", "now"].some((k) => overLimit(m[k], 40))) return true;
    if (m.leaks != null && (!Array.isArray(m.leaks) || m.leaks.length > 8 || m.leaks.some((x) => typeof x !== "string" || x.length > 120))) return true;
  }
  const a = body.answers;
  if (a != null) {
    if (typeof a !== "object" || Array.isArray(a)) return true;
    const keys = Object.keys(a);
    if (keys.length > 20) return true;
    for (const k of keys) {
      if (k.length > 10) return true;
      const v = a[k];
      if (typeof v === "number") { if (!Number.isFinite(v)) return true; continue; }
      if (typeof v !== "string" || v.length > 300) return true;
    }
  }
  return false;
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
    m: { leak: str(m.leak, 40), year: str(m.year, 40), fixed: str(m.fixed, 40), now: str(m.now, 40), leaks: (Array.isArray(m.leaks) ? m.leaks : []).slice(0, 6).map((x) => str(x, 120)) },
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

// Canonical siteverify. Fail closed on network errors, non-2xx, and a bad verdict.
// The secret is never logged. Tokens are single-use; the widget resets after a try.
export async function verifyTurnstile(env, token, ip) {
  const secret = typeof env.TURNSTILE_SECRET_KEY === "string" ? env.TURNSTILE_SECRET_KEY.trim() : "";
  if (!secret) return { ok: false, error: "turnstile_unconfigured", status: 503 };
  if (typeof token !== "string" || token.length < 1 || token.length > 2048) return { ok: false, error: "turnstile_failed", status: 403 };
  const hosts = turnstileHostnames(env);
  let result;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 10000);
  try {
    const body = new URLSearchParams({ secret, response: token });
    if (ip) body.set("remoteip", ip);
    const r = await fetch(SITEVERIFY, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      signal: ctl.signal,
    });
    if (!r.ok) return { ok: false, error: "turnstile_failed", status: 403 };
    result = await r.json();
  } catch (e) {
    return { ok: false, error: "turnstile_failed", status: 403 };
  } finally {
    clearTimeout(timer);
  }
  const host = result && typeof result.hostname === "string" ? result.hostname.toLowerCase() : "";
  if (!result || result.success !== true || result.action !== TURNSTILE_ACTION || !hosts.has(host)) {
    return { ok: false, error: "turnstile_failed", status: 403 };
  }
  return { ok: true };
}

// Public site key only. The secret is never read here.
export async function onRequestGet({ env }) {
  const siteKey = typeof env.TURNSTILE_SITE_KEY === "string" ? env.TURNSTILE_SITE_KEY.trim() : "";
  return json({ siteKey: SITE_KEY_RE.test(siteKey) ? siteKey : null });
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
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ ok: false, error: "bad_json" }, 400);

  // Honeypot: bots fill the hidden field. Answer like a success and keep nothing.
  if (typeof body.hp === "string" && body.hp.trim()) return json({ ok: true, stored: false, emailed: false });

  if (sizeError(body)) return json({ ok: false, error: "invalid" }, 422);

  const origin = new URL(request.url).origin;
  const L = clean(body, origin);
  if (!L.name || !EMAIL.test(L.email) || CTRL.test(L.name) || CTRL.test(L.email) || CTRL.test(L.business)) {
    return json({ ok: false, error: "invalid" }, 422);
  }

  const ip = (request.headers.get("cf-connecting-ip") || "").slice(0, 64);
  const verdict = await verifyTurnstile(env, body["cf-turnstile-response"], ip);
  if (!verdict.ok) return json({ ok: false, error: verdict.error, stored: false, emailed: false }, verdict.status);

  const ipHash = await sha256(ip + (env.LEAD_SALT || "marvz"));
  let stored = false;
  if (env.DB) {
    let recent, today;
    try {
      recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM leads WHERE ip_hash = ?1 AND created_at > datetime('now', '-1 hour')").bind(ipHash).first();
      today = await env.DB.prepare("SELECT COUNT(*) AS n FROM leads WHERE created_at > datetime('now', '-1 day')").first();
    } catch (e) {
      return json({ ok: false, error: "unavailable", stored: false, emailed: false }, 503);
    }
    if (recent && Number(recent.n) >= PER_HOUR) return json({ ok: false, error: "rate_limited", stored: false, emailed: false }, 429);
    if (today && Number(today.n) >= dailyCap(env)) return json({ ok: false, error: "daily_cap", stored: false, emailed: false }, 429);
    await env.DB.prepare(`INSERT INTO leads (lang, market, currency, headline, source, name, business, email, whatsapp, website, sector, answers,
      speed_score, revenue, leak, fixed, leaks, budget, authority, timeline, qualified, recommended, report_url, ip_hash, country, user_agent)
      VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23, ?24, ?25, ?26)`)
      .bind(L.lang, L.market, L.currency, L.headline, L.source, L.name, L.business, L.email, L.whatsapp, L.website, L.sector, L.answers,
        L.speed_score, L.revenue, L.leak, L.fixed, L.leaks, L.budget, L.authority, L.timeline, L.qualified, L.recommended, L.report_url, ipHash,
        (request.cf && request.cf.country) || "", str(request.headers.get("user-agent") || "", 200))
      .run();
    stored = true;
  }

  // No database means the per-recipient cap cannot be enforced, so no email goes out.
  let emailed = false;
  if (stored && env.RESEND_API_KEY && env.LEAD_FROM) {
    const cap = visitorEmailCap(env);
    let already = 0;
    if (cap > 0) {
      try {
        const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM leads WHERE email = ?1 AND created_at > datetime('now', '-1 day')").bind(L.email).first();
        already = row ? Number(row.n) - 1 : 0;
      } catch (e) { already = cap; }
    }
    if (cap > 0 && already < cap) {
      try { emailed = await send(env, L.email, visitorEmail(L), env.LEAD_NOTIFY); } catch (e) {}
    }
    if (env.LEAD_NOTIFY && EMAIL.test(String(env.LEAD_NOTIFY).trim())) {
      const p = send(env, env.LEAD_NOTIFY.trim(), ownerEmail(L), L.email).catch(() => {});
      if (waitUntil) waitUntil(p); else await p;
    }
  }
  return json({ ok: true, stored, emailed });
}
