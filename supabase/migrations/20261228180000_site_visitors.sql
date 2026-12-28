-- =============================================================================
-- GDG-ADITYA-UNIVERSITY: Anonymous Unique Website Visitors Table
-- Target Supabase Project: isssufbqfzgimypkyrdc (ap-south-1, PG 17)
-- =============================================================================
-- SAFETY:
--   - Additive only: NO DROP TABLE, NO TRUNCATE, NO DELETE, NO data overwrites.
--   - TEXT primary key matches existing live tables (`users`, `events`, etc.).
--   - Stores ONLY a one-way SHA-256 hash (`visitor_hash`) of an anonymous,
--     opaque first-party cookie ID (`gdg_vid`). Zero PII or IP addresses stored.
--   - RLS enabled and all `anon`/`authenticated` privileges explicitly revoked.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.site_visitors (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  visitor_hash TEXT NOT NULL UNIQUE,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  visit_count INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_site_visitors_last_seen_at
  ON public.site_visitors (last_seen_at DESC);

ALTER TABLE public.site_visitors ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE public.site_visitors FROM anon, authenticated;
