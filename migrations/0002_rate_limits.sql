-- Additive only. Safe to run more than once. Does not change or delete lead rows.
-- Adds an index for the per-recipient email cap, and a counter table for /api/speed.
-- Run once in the D1 console (marvz-leads), or:
--   npx wrangler d1 execute marvz-leads --remote --file=migrations/0002_rate_limits.sql

CREATE INDEX IF NOT EXISTS leads_email_created ON leads (email, created_at);

CREATE TABLE IF NOT EXISTS rate_buckets (
  kind TEXT NOT NULL,
  key TEXT NOT NULL,
  window_start TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (kind, key, window_start)
);
