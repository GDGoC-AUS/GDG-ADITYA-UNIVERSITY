# Deployment Readiness Report — GDG on Campus Aditya University

**Status:** **NOT YET CLEARED FOR PRODUCTION DEPLOY** (awaiting browser visual check, hosted DB verification, and live R2/Resend credentials).

## 1. Architecture Summary (Unchanged)

- **Frontend:** Next.js 15 (App Router), TypeScript, Tailwind CSS v4
- **Backend:** NestJS 11 modular monolith (`/api/v1`)
- **Database:** PostgreSQL + Prisma ORM (clean baseline migration `20261001000000_init_gdg_platform`)
- **Media Storage:** Cloudflare R2 S3-compatible integration (`apps/api/src/storage/r2-storage.service.ts`, backend-only credentials)
- **Email:** Resend with persistent `email_delivery_logs` retry tracking

## 2. Prisma Postgres Compatibility

- **Provider check:** `datasource db { provider = "postgresql"; url = env("DATABASE_URL"); directUrl = env("DIRECT_URL") }` — compatible with hosted PostgreSQL / Prisma Postgres.
- **Pooling safety audit:** Zero session-level locks (`pg_advisory_lock`), `LISTEN`/`NOTIFY`, `PREPARE`, or `SET search_path` calls found in `apps/api/src/` or `prisma/`. All registration concurrency locks use transaction-scoped `FOR UPDATE` / `pg_advisory_xact_lock`.
- **Hosted test DB status:** **BLOCKED (no hosted credentials provided).** Before production cutover:
  1. Provision a **fresh hosted test database** (do NOT point at production).
  2. Set `DATABASE_URL` (pooled runtime URL) and `DIRECT_URL` (direct non-pooled migration URL).
  3. Run `pnpm exec prisma migrate deploy --schema=./prisma/schema.prisma`.
  4. Run `SEED_ADMIN_EMAIL=... SEED_ADMIN_PASSWORD=<strong-password> pnpm db:seed`.
  5. Re-run concurrency, duplicate, and transaction verification against the hosted test database.

## 3. Cloudflare R2 Integration

- **Implemented:** `R2StorageService` + `MediaController` (`/api/v1/media/status`, `/api/v1/media/upload`, `/api/v1/media/signed-url`, `DELETE /api/v1/media`).
- **Security controls:**
  - Credentials strictly on the backend (`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`) — zero `NEXT_PUBLIC_` exposure.
  - MIME allowlist (`image/jpeg`, `image/png`, `image/webp`, `image/gif`, `application/pdf`). SVGs are rejected on upload to prevent stored XSS.
  - Magic-byte header verification rejects spoofed `Content-Type` payloads.
  - Size limits: 5 MB images, 10 MB PDFs.
  - Path traversal (`..`, `/`, `\`) blocked on filenames and object keys.
  - `private/` vs `public/` prefix separation: backups are strictly forced to `private/backups/`, and only `SUPER_ADMIN` can delete backups.
- **Live bucket status:** **BLOCKED (no R2 credentials/bucket provided).** After creating a private R2 bucket and backend-scoped API token, test upload, signed retrieval, public delivery (if `R2_PUBLIC_BASE_URL` is mapped strictly to `public/`), and deletion.

## 4. Production Configuration Checklist

- [ ] `DATABASE_URL` (pooled) and `DIRECT_URL` (direct) configured on backend.
- [ ] `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` configured on backend (bucket set to private).
- [ ] `R2_PUBLIC_BASE_URL` configured only if exposing intentionally public `public/` assets.
- [ ] `RESEND_API_KEY`, verified domain `EMAIL_FROM`, and `ADMIN_CONTACT_EMAIL` set; send one live confirmation & contact email test.
- [ ] `COOKIE_SECURE=true`, `NODE_ENV=production`, `ENABLE_SWAGGER=false`.
- [ ] Strong random `SEED_ADMIN_PASSWORD` (rotate/unset after initial seed).
- [ ] `CORS_ORIGINS` set strictly to the production origin; keep `NEXT_PUBLIC_API_URL=""` so Next.js proxies `/api/v1/*` same-origin for `HttpOnly` cookie auth.
- [ ] Replace placeholder SVGs in `/admin/settings` (`collage_photos`) with authorized Aditya University GDG photos.

## 5. Database Backup & Restore Strategy (R2)

- Script: [`scripts/backup-db-to-r2.mjs`](./scripts/backup-db-to-r2.mjs)
- Uses `DIRECT_URL` with `pg_dump --no-owner --no-privileges | gzip -9` and uploads directly to `private/backups/gdg-aditya-<timestamp>.sql.gz` with `Cache-Control: private, no-store`.
- Schedule daily (e.g. cron/CI job) and verify periodic restore onto a **disposable** PostgreSQL database:
  ```bash
  gunzip -c gdg-aditya-<timestamp>.sql.gz | psql "$DISPOSABLE_TEST_DB_URL"
  ```
- Configure an R2 lifecycle retention rule (e.g., retain 30 daily backups under `private/backups/`).

## 6. Browser Visual Verification Blocker

- Chrome remote debugging (`DevToolsActivePort`) was unavailable on this machine (`chrome://inspect/#remote-debugging` not enabled).
- Required before deploy: inspect `/` at `1440×900` and `390×844` against the GDG Davao reference, confirm downward motion of `.gdg-collage-track-col1` (`55s`) and `.gdg-collage-track-col2` (`65s`), test guest registration in UI, and click through `/admin/login` and `/admin/dashboard`.
