# Operations, Backup & Recovery Runbook

## Backup status and ownership

The application uses Supabase PostgreSQL with Postgres.js. This repository does not configure an automated backup job or include an automated backup uploader. Assign an operator and cadence before production; store backups encrypted and access-controlled outside this repository. Do not represent Supabase plan-level backups as configured until the plan, schedule, retention, and restore path have been verified.

The manual database backup below captures the application's `public` schema. It does not capture Supabase Storage object bytes, so Storage needs a separately designed and tested backup/export procedure. No RPO or RTO is established until recurring backups and successful restore drills are recorded.

## Manual database backup

Use an administrative/direct PostgreSQL connection supplied via a protected secret manager. Use `pg_dump` compatible with the hosted server version. Do not put database credentials in command-line literals, source files, or logs.

```bash
umask 077
export BACKUP_FILE="gdg-aditya-$(date -u +%Y%m%dT%H%M%SZ).dump"
pg_dump --format=custom --no-owner --no-acl --schema=public \
  --file="$BACKUP_FILE" "$DIRECT_URL"
sha256sum "$BACKUP_FILE"
```

Transfer the dump and checksum to encrypted, access-controlled backup storage. Record timestamp, source project, file size, checksum, operator, and location. Set a retention period with the data owner and remove expired copies according to that policy.

## Restore drill

Restore only to a newly provisioned, isolated recovery/staging database. Never restore over production:

```bash
pg_restore --list "$BACKUP_FILE"
pg_restore --clean --if-exists --no-owner --no-acl \
  --dbname="$RECOVERY_DB_URL" "$BACKUP_FILE"
psql "$RECOVERY_DB_URL" -v ON_ERROR_STOP=1 \
  -c 'SELECT COUNT(*) FROM public.events' \
  -c 'SELECT COUNT(*) FROM public.registrations'
```

Run a staging API against the restored database. Verify readiness, public API reads, admin authentication, and representative CRUD; record the drill date, result, and elapsed time. Validate Storage object restoration separately.

## Permission migration verification

The additive SQL at `supabase/migrations/20261227123000_revoke_public_table_access.sql` must be reviewed before production execution. It revokes direct `public` table/view and sequence privileges from `anon` and `authenticated` and adjusts `postgres` default grants for future objects. It does not change backend-role grants, RLS, or Storage schema permissions. After applying in staging, confirm:

```sql
SELECT grantee, table_schema, table_name, privilege_type
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND grantee IN ('anon', 'authenticated')
ORDER BY grantee, table_name, privilege_type;
```

Expected: no rows. Confirm the API's backend database role still has the required `public` CRUD and `storage.objects` access. Do not disable RLS or alter Supabase Storage grants as part of this migration.

Also verify no `anon`/`authenticated` sequence privileges remain:

```sql
SELECT r.rolname, n.nspname, c.relname,
       has_sequence_privilege(r.rolname, c.oid, 'USAGE') AS can_use,
       has_sequence_privilege(r.rolname, c.oid, 'SELECT') AS can_select,
       has_sequence_privilege(r.rolname, c.oid, 'UPDATE') AS can_update
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
CROSS JOIN pg_roles r
WHERE n.nspname = 'public'
  AND c.relkind = 'S'
  AND r.rolname IN ('anon', 'authenticated')
  AND (has_sequence_privilege(r.rolname, c.oid, 'USAGE')
       OR has_sequence_privilege(r.rolname, c.oid, 'SELECT')
       OR has_sequence_privilege(r.rolname, c.oid, 'UPDATE'));
```

## Deployment rollback

1. Redeploy the previous known-good application image/commit.
2. Verify `GET /api/v1/health/ready` returns `200` with `"database": "up"`.
3. Check API error rates, admin sign-in, and recent email delivery status.
4. Prefer additive forward fixes. If data recovery is required, restore only into an isolated database, validate it, and plan a controlled cutover; do not restore over the live database.

## Operational configuration

- API `DATABASE_URL`: backend-only Supabase PostgreSQL role with TLS.
- API `COOKIE_SECURE=true`; API `CORS_ORIGINS` is the exact single production HTTPS origin.
- Web `API_URL`: server-only NestJS origin used by Next.js rewrites; browser requests remain same-origin.
- API `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`: server-only Storage configuration.
- API `RESEND_API_KEY` and verified `EMAIL_FROM`: required for transactional messages.
- Bootstrap credentials are one-time CLI inputs; do not configure them on the web service or leave them enabled in the API runtime.
