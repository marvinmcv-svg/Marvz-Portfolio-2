-- Revenue Leak Scan leads (Cloudflare D1, bound to the Pages project as DB).
-- Run once: paste into the D1 database's Console in the Cloudflare dashboard, or
--   npx wrangler d1 execute <database-name> --remote --file=migrations/0001_leads.sql
CREATE TABLE IF NOT EXISTS leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  lang TEXT, market TEXT, currency TEXT, headline INTEGER, source TEXT,
  name TEXT NOT NULL, business TEXT, email TEXT NOT NULL, whatsapp TEXT, website TEXT,
  sector TEXT, answers TEXT, speed_score INTEGER,
  revenue INTEGER, leak INTEGER, fixed INTEGER, leaks TEXT,
  budget TEXT, authority TEXT, timeline TEXT, qualified INTEGER NOT NULL DEFAULT 0, recommended TEXT,
  report_url TEXT, ip_hash TEXT, country TEXT, user_agent TEXT,
  status TEXT NOT NULL DEFAULT 'new' -- for you: new, contacted, won, lost
);
CREATE INDEX IF NOT EXISTS leads_created ON leads (created_at);
CREATE INDEX IF NOT EXISTS leads_ip ON leads (ip_hash, created_at);
CREATE INDEX IF NOT EXISTS leads_qualified ON leads (qualified, created_at);
