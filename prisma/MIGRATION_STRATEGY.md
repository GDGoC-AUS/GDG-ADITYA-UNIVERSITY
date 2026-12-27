# Database Migration Strategy

## Why the Baseline Was Repaired

The original repository had three RLS-only SQL migrations (`prisma/migrations-legacy/`) that ran `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` against tables created outside migrations via `prisma db push` (including legacy `payments` and `payment_events` tables). Deploying those migrations onto an empty PostgreSQL database fails.

## Fresh Databases (Local Docker / New Production DB)

1. Ensure PostgreSQL 16+ is running and `DATABASE_URL` / `DIRECT_URL` are configured.
2. Run:
   ```bash
   pnpm exec prisma migrate deploy --schema=./prisma/schema.prisma
   ```
3. Optional development seed:
   ```bash
   pnpm db:seed
   ```

## Existing Databases (Non-Destructive Upgrade)

Do **NOT** run `prisma migrate reset` or `prisma db push --force-reset` on production databases.

1. Take a verified `pg_dump` backup first.
2. Apply additive schema updates from `prisma/legacy-upgrade.sql` (adds `password_hash`, `event_categories`, `chapter_members`, `projects`, `articles`, `contact_messages`, `site_settings`, `email_delivery_logs`, guest registration columns on `registrations`, and `token_hash` on `sessions` without deleting data).
3. Migrate existing `ADMIN` users to `SUPER_ADMIN` and set passwords for admin accounts via the CLI/seed script.
4. Mark the baseline migration as applied:
   ```bash
   pnpm exec prisma migrate resolve --applied 20261001000000_init_gdg_platform --schema=./prisma/schema.prisma
   ```
5. Verify with `pnpm exec prisma migrate status --schema=./prisma/schema.prisma`.
