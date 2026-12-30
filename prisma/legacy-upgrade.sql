-- Non-destructive upgrade script for existing databases created via legacy db push.
-- Take a pg_dump backup before running. Does NOT drop any tables or delete data.

-- 1. Extend UserRole enum with SUPER_ADMIN and EDITOR (run outside a transaction in PG < 12)
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'SUPER_ADMIN';
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'EDITOR';

-- 2. Add auth & profile fields to users
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "password_hash" TEXT,
  ADD COLUMN IF NOT EXISTS "department" TEXT,
  ADD COLUMN IF NOT EXISTS "academic_year" TEXT;

-- 3. Add hashed token metadata to sessions
ALTER TABLE "sessions"
  ADD COLUMN IF NOT EXISTS "token_hash" TEXT,
  ADD COLUMN IF NOT EXISTS "ip_address" TEXT,
  ADD COLUMN IF NOT EXISTS "user_agent" TEXT;

-- 4. Create event_categories and link events
CREATE TABLE IF NOT EXISTS "event_categories" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL UNIQUE,
  "slug" TEXT NOT NULL UNIQUE,
  "description" TEXT,
  "color" TEXT DEFAULT '#4285F4',
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE "events"
  ADD COLUMN IF NOT EXISTS "start_date" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "end_date" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "venue_text" TEXT,
  ADD COLUMN IF NOT EXISTS "waitlist_enabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "category_id" TEXT;

-- 5. Enable guest registrations without breaking existing user registrations
ALTER TABLE "registrations"
  ALTER COLUMN "user_id" DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS "full_name" TEXT,
  ADD COLUMN IF NOT EXISTS "email" TEXT,
  ADD COLUMN IF NOT EXISTS "normalized_email" TEXT,
  ADD COLUMN IF NOT EXISTS "department" TEXT,
  ADD COLUMN IF NOT EXISTS "academic_year" TEXT,
  ADD COLUMN IF NOT EXISTS "cancellation_token_hash" TEXT,
  ADD COLUMN IF NOT EXISTS "checked_in_at" TIMESTAMP(3);

CREATE UNIQUE INDEX IF NOT EXISTS "registrations_event_id_normalized_email_key"
  ON "registrations"("event_id", "normalized_email");
CREATE UNIQUE INDEX IF NOT EXISTS "registrations_cancellation_token_hash_key"
  ON "registrations"("cancellation_token_hash");
CREATE INDEX IF NOT EXISTS "registrations_event_id_status_idx"
  ON "registrations"("event_id", "status");

-- 6. Promote legacy ADMIN rows to SUPER_ADMIN after enum commit
-- UPDATE "users" SET "role" = 'SUPER_ADMIN' WHERE "role" = 'ADMIN';
-- Note: Legacy "payments" and "payment_events" tables are intentionally retained as archived
-- read-only history until manually reviewed and exported.
