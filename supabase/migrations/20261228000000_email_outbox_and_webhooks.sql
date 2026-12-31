-- =============================================================================
-- GDG-ADITYA-UNIVERSITY: Transactional Email Outbox & Webhook Deduplication
-- Target Supabase Project: isssufbqfzgimypkyrdc (ap-south-1, PG 17)
-- =============================================================================
-- SAFETY:
--   - Additive only: NO DROP TABLE, NO TRUNCATE, NO DELETE, NO data overwrites.
--   - All PKs/FKs use TEXT with DEFAULT gen_random_uuid()::text to match live DB.
--   - RLS enabled on new tables; anon/authenticated grants explicitly revoked.
--   - NOT applied automatically to production. Review and run before cutover.
--
-- IMPORTANT POSTGRES NOTE:
--   - ALTER TYPE "EmailStatus" ADD VALUE IF NOT EXISTS ... must not be
--     referenced by statements using the newly added enum labels inside the
--     same transaction. Run in autocommit mode (standard in Supabase SQL Editor
--     and psql without BEGIN/COMMIT).
--
-- ROLLBACK (manual, only if reverting before any production traffic uses it):
--   DROP TABLE IF EXISTS public.email_webhook_events;
--   ALTER TABLE public.email_delivery_logs
--     DROP COLUMN IF EXISTS idempotency_key,
--     DROP COLUMN IF EXISTS provider_message_id,
--     DROP COLUMN IF EXISTS delivery_status,
--     DROP COLUMN IF EXISTS error_kind,
--     DROP COLUMN IF EXISTS next_attempt_at,
--     DROP COLUMN IF EXISTS last_attempt_at,
--     DROP COLUMN IF EXISTS locked_at,
--     DROP COLUMN IF EXISTS locked_by,
--     DROP COLUMN IF EXISTS max_attempts,
--     DROP COLUMN IF EXISTS dead_lettered_at,
--     DROP COLUMN IF EXISTS delivered_at,
--     DROP COLUMN IF EXISTS delayed_at,
--     DROP COLUMN IF EXISTS bounced_at,
--     DROP COLUMN IF EXISTS complained_at,
--     DROP COLUMN IF EXISTS failed_at,
--     DROP COLUMN IF EXISTS reply_to,
--     DROP COLUMN IF EXISTS html_body,
--     DROP COLUMN IF EXISTS text_body,
--     DROP COLUMN IF EXISTS sensitive,
--     DROP COLUMN IF EXISTS template_version;
--   (PostgreSQL does not drop individual enum values in place; unused labels
--    in "EmailStatus" are harmless.)
-- =============================================================================

-- 1. Extend EmailStatus enum with outbox & delivery lifecycle states
ALTER TYPE "EmailStatus" ADD VALUE IF NOT EXISTS 'QUEUED';
ALTER TYPE "EmailStatus" ADD VALUE IF NOT EXISTS 'PROCESSING';
ALTER TYPE "EmailStatus" ADD VALUE IF NOT EXISTS 'DELIVERED';
ALTER TYPE "EmailStatus" ADD VALUE IF NOT EXISTS 'DELAYED';
ALTER TYPE "EmailStatus" ADD VALUE IF NOT EXISTS 'BOUNCED';
ALTER TYPE "EmailStatus" ADD VALUE IF NOT EXISTS 'COMPLAINED';
ALTER TYPE "EmailStatus" ADD VALUE IF NOT EXISTS 'DEAD_LETTER';

-- 2. Extend email_delivery_logs to serve as a transactional outbox + audit trail
ALTER TABLE public.email_delivery_logs
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT,
  ADD COLUMN IF NOT EXISTS provider_message_id TEXT,
  ADD COLUMN IF NOT EXISTS delivery_status TEXT,
  ADD COLUMN IF NOT EXISTS error_kind TEXT,
  ADD COLUMN IF NOT EXISTS next_attempt_at TIMESTAMPTZ DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS last_attempt_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS locked_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS locked_by TEXT,
  ADD COLUMN IF NOT EXISTS max_attempts INTEGER NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS dead_lettered_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS delayed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS bounced_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS complained_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS failed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS reply_to TEXT,
  ADD COLUMN IF NOT EXISTS html_body TEXT,
  ADD COLUMN IF NOT EXISTS text_body TEXT,
  ADD COLUMN IF NOT EXISTS sensitive BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS template_version TEXT NOT NULL DEFAULT '1';

-- 3. Backfill provider_message_id and delivery_status for existing rows safely
UPDATE public.email_delivery_logs
SET provider_message_id = payload->>'providerMessageId'
WHERE provider_message_id IS NULL
  AND payload ? 'providerMessageId';

UPDATE public.email_delivery_logs
SET delivery_status = CASE
  WHEN status::text = 'SENT' THEN 'accepted'
  WHEN status::text = 'FAILED' THEN 'failed'
  ELSE 'pending'
END
WHERE delivery_status IS NULL;

-- 4. Indexes for idempotency, worker polling (SKIP LOCKED), and webhook lookups
CREATE UNIQUE INDEX IF NOT EXISTS idx_email_logs_idempotency_key_uniq
  ON public.email_delivery_logs (idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_email_logs_outbox_poll
  ON public.email_delivery_logs (status, next_attempt_at, created_at);

CREATE INDEX IF NOT EXISTS idx_email_logs_provider_msg_id
  ON public.email_delivery_logs (provider_message_id)
  WHERE provider_message_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_email_logs_delivery_status
  ON public.email_delivery_logs (delivery_status, created_at);

CREATE INDEX IF NOT EXISTS idx_email_logs_template_created
  ON public.email_delivery_logs (template, created_at);

-- 5. Webhook event deduplication table (Svix event IDs)
CREATE TABLE IF NOT EXISTS public.email_webhook_events (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  provider TEXT NOT NULL DEFAULT 'resend',
  svix_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  provider_message_id TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ,
  CONSTRAINT email_webhook_events_provider_svix_uniq UNIQUE (provider, svix_id)
);

CREATE INDEX IF NOT EXISTS idx_email_webhook_events_msg_id
  ON public.email_webhook_events (provider_message_id)
  WHERE provider_message_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_email_webhook_events_received_at
  ON public.email_webhook_events (received_at DESC);

ALTER TABLE public.email_webhook_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE public.email_webhook_events FROM anon, authenticated;
