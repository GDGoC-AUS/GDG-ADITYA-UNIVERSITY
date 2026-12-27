-- =============================================================================
-- GDG-ADITYA-UNIVERSITY: Additive Schema Reconciliation Migration (REVISED DRAFT)
-- Target Supabase Project: tduospgqbxmfaulpxeot (ap-southeast-2, PG 17.6.1.166)
-- =============================================================================
-- SAFETY:
--   - Additive only: NO DROP TABLE, NO TRUNCATE, NO DELETE, NO data overwrites.
--   - NOT applied automatically to production. Review and approve before running.
--   - All 38 existing tables (including payments, payment_events) and rows are preserved.
--
-- IMPORTANT TYPE ALIGNMENT (verified against live DB on 2026-12-27):
--   - All existing PK/FK ID columns in live DB (users.id, events.id,
--     registrations.id, sessions.id, otp_codes.id, etc.) are TEXT (not UUID).
--   - All new tables and foreign keys in this migration use TEXT with
--     DEFAULT gen_random_uuid()::text to match live tables and avoid FK errors.
--   - Existing sessions.token and registrations.user_id are currently NOT NULL;
--     both are safely relaxed (DROP NOT NULL) to support hashed sessions
--     (token_hash) and guest student registrations without deleting data.
--   - ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS ... must NOT be followed
--     by statements referencing the new enum values inside the same transaction.
-- =============================================================================

-- 1. New enum types required by backend modules not yet in live Supabase DB
DO $$ BEGIN
  CREATE TYPE "ChapterTeamGroup" AS ENUM ('FACULTY', 'ORGANIZERS', 'TECHNICAL', 'DESIGN', 'EVENTS', 'COMMUNITY');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "ArticleStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "ContactMessageStatus" AS ENUM ('NEW', 'READ', 'REPLIED', 'ARCHIVED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "EmailStatus" AS ENUM ('PENDING', 'SENT', 'FAILED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. Additional UserRole values (additive; keeps existing ADMIN value & rows untouched)
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'SUPER_ADMIN';
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'EDITOR';

-- 3. New tables required by backend modules (TEXT PKs match live schema)
CREATE TABLE IF NOT EXISTS public.event_categories (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  color TEXT DEFAULT '#4285F4',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.chapter_members (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  team_group "ChapterTeamGroup" NOT NULL DEFAULT 'ORGANIZERS',
  bio TEXT,
  photo_url TEXT,
  github_url TEXT,
  linkedin_url TEXT,
  twitter_url TEXT,
  website_url TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.projects (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL,
  cover_image TEXT,
  technologies TEXT[] NOT NULL DEFAULT '{}',
  team_members TEXT[] NOT NULL DEFAULT '{}',
  github_url TEXT,
  live_demo_url TEXT,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.articles (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  excerpt TEXT,
  content TEXT NOT NULL,
  cover_image TEXT,
  category TEXT NOT NULL DEFAULT 'Engineering',
  tags TEXT[] NOT NULL DEFAULT '{}',
  status "ArticleStatus" NOT NULL DEFAULT 'DRAFT',
  seo_title TEXT,
  seo_description TEXT,
  author_name TEXT,
  published_at TIMESTAMPTZ,
  author_id TEXT REFERENCES public.users(id) ON UPDATE CASCADE ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.contact_messages (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  status "ContactMessageStatus" NOT NULL DEFAULT 'NEW',
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.site_settings (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  key TEXT NOT NULL UNIQUE,
  value JSONB NOT NULL,
  description TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.email_delivery_logs (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  recipient TEXT NOT NULL,
  subject TEXT NOT NULL,
  template TEXT NOT NULL,
  payload JSONB NOT NULL,
  status "EmailStatus" NOT NULL DEFAULT 'PENDING',
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  sent_at TIMESTAMPTZ,
  related_entity_type TEXT,
  related_entity_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Additive columns on existing tables (all nullable or defaulted)
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS password_hash TEXT,
  ADD COLUMN IF NOT EXISTS department TEXT,
  ADD COLUMN IF NOT EXISTS academic_year TEXT;

ALTER TABLE public.events
  ADD COLUMN IF NOT EXISTS start_date TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS end_date TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS venue_text TEXT,
  ADD COLUMN IF NOT EXISTS waitlist_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS category_id TEXT;

DO $$ BEGIN
  ALTER TABLE public.events
    ADD CONSTRAINT events_category_id_fkey
    FOREIGN KEY (category_id) REFERENCES public.event_categories(id)
    ON UPDATE CASCADE ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.registrations
  ADD COLUMN IF NOT EXISTS full_name TEXT,
  ADD COLUMN IF NOT EXISTS email TEXT,
  ADD COLUMN IF NOT EXISTS normalized_email TEXT,
  ADD COLUMN IF NOT EXISTS department TEXT,
  ADD COLUMN IF NOT EXISTS academic_year TEXT,
  ADD COLUMN IF NOT EXISTS cancellation_token_hash TEXT,
  ADD COLUMN IF NOT EXISTS checked_in_at TIMESTAMPTZ;

-- Required so PublicRegistrationsService can insert guest registrations without user_id
ALTER TABLE public.registrations
  ALTER COLUMN user_id DROP NOT NULL;

ALTER TABLE public.sessions
  ADD COLUMN IF NOT EXISTS token_hash TEXT,
  ADD COLUMN IF NOT EXISTS ip_address TEXT,
  ADD COLUMN IF NOT EXISTS user_agent TEXT;

-- Required so SessionService can insert hashed sessions without raw token
ALTER TABLE public.sessions
  ALTER COLUMN token DROP NOT NULL;

-- 5. Enable RLS on new tables (default-deny for anon/authenticated PostgREST roles;
--    NestJS backend connects via trusted server-side PostgreSQL role and enforces RBAC)
ALTER TABLE public.event_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chapter_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_delivery_logs ENABLE ROW LEVEL SECURITY;

-- 6. Additive indexes & partial unique indexes for safe compatibility with legacy NULL rows
CREATE INDEX IF NOT EXISTS idx_chapter_members_group_sort ON public.chapter_members (team_group, sort_order);
CREATE INDEX IF NOT EXISTS idx_chapter_members_active ON public.chapter_members (is_active);
CREATE INDEX IF NOT EXISTS idx_projects_pub_featured ON public.projects (is_published, is_featured);
CREATE INDEX IF NOT EXISTS idx_projects_sort ON public.projects (sort_order);
CREATE INDEX IF NOT EXISTS idx_articles_status_pub ON public.articles (status, published_at);
CREATE INDEX IF NOT EXISTS idx_contact_messages_status_created ON public.contact_messages (status, created_at);
CREATE INDEX IF NOT EXISTS idx_email_logs_status_created ON public.email_delivery_logs (status, created_at);
CREATE INDEX IF NOT EXISTS idx_email_logs_entity ON public.email_delivery_logs (related_entity_type, related_entity_id);
CREATE INDEX IF NOT EXISTS idx_events_category_id ON public.events (category_id);
CREATE INDEX IF NOT EXISTS idx_registrations_norm_email ON public.registrations (normalized_email);
CREATE UNIQUE INDEX IF NOT EXISTS idx_registrations_event_norm_email_uniq
  ON public.registrations (event_id, normalized_email)
  WHERE normalized_email IS NOT NULL AND status <> 'CANCELLED';
CREATE UNIQUE INDEX IF NOT EXISTS idx_registrations_cancel_token_hash_uniq
  ON public.registrations (cancellation_token_hash)
  WHERE cancellation_token_hash IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_sessions_token_hash_uniq
  ON public.sessions (token_hash)
  WHERE token_hash IS NOT NULL;
