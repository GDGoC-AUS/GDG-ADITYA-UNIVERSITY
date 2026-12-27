# Production Deployment Readiness — GDG Aditya University

**Status: NOT CLEARED.** No production credentials were available to verify the hosted database, storage, email delivery, domain, or deployment settings. The SQL permission migration below is review-only and has not been run.

## Architecture

- **Frontend:** Next.js App Router.
- **API:** NestJS REST API (`/api/v1`), using Postgres.js.
- **Database:** Supabase PostgreSQL. Runtime SQL is issued by the NestJS API; Prisma files in this repository are legacy and are not the active database layer.
- **Object storage:** Supabase Storage through its server-side SDK; optional Supabase S3-compatible access for direct object operations.
- **Transactional email:** Resend.

The web application contains no Supabase client or direct table queries. Its data requests go through the NestJS API. The only `@supabase/supabase-js` use is in the backend Supabase Storage provider. `StorageService` also reads `storage.objects` for quota accounting using the backend PostgreSQL connection. The permission migration is scoped to `public` tables and sequences and does not change `storage` grants, Storage policies, or RLS.

## Database permissions — review before applying

After confirming the application code has no direct table access through Supabase PostgREST, the following additive migration removes direct privileges on `public` tables and sequences from the browser-facing database roles. The NestJS database role and all other roles retain their existing permissions. It does not disable RLS or touch `storage` or other schemas.

```sql
REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL PRIVILEGES ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL PRIVILEGES ON SEQUENCES FROM anon, authenticated;
```

The first two statements remove direct table/view and sequence privileges already granted in `public`. The default-privilege statements prevent those grants from being applied to future `public` tables and sequences created by `postgres`. Apply only as part of a reviewed production change, using the role that owns the application's tables; verify that role is `postgres` before applying. This SQL is present as `supabase/migrations/20261227123000_revoke_public_table_access.sql`; it is not run by the application or this preparation task.

After applying in staging, verify effective grants and run the smoke checklist below before production. Run the same checks against production only after explicit approval of the reviewed SQL:

```sql
SELECT grantee, table_schema, table_name, privilege_type
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND grantee IN ('anon', 'authenticated')
ORDER BY grantee, table_name, privilege_type;
```

Expected: no rows. Confirm the NestJS runtime database role can still read/write application data and query `storage.objects`. RLS remains enabled/unchanged.

Check sequence grants separately; this should also return no rows:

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

## Production environment variables

Set secrets only in the API deployment's secret store. The web deployment needs no database, Supabase service-role, S3 secret, Resend, or bootstrap credentials.

### API (`apps/api`)

| Variable                                                                                     | Production setting                                                                                                                                                                                                    |
| -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                                                                                   | Required: `production`.                                                                                                                                                                                               |
| `PORT`                                                                                       | Optional; default `3001`.                                                                                                                                                                                             |
| `DATABASE_URL`                                                                               | Required. Supabase PostgreSQL URL for the backend runtime role. Postgres.js requires TLS for hosted databases by default.                                                                                             |
| `DIRECT_URL`                                                                                 | Optional direct/admin connection for the one-time bootstrap CLI and operator database tasks; never use it in the browser.                                                                                             |
| `DB_SSL`                                                                                     | Set `require` (or `verify-full` when the trusted CA configuration is available). `disable` is rejected for hosted production PostgreSQL.                                                                              |
| `DB_POOL_MAX`                                                                                | Optional; default `10`.                                                                                                                                                                                               |
| `DB_IDLE_TIMEOUT_SEC` / `DB_IDLE_TIMEOUT_SECONDS`                                            | Optional; default `20`.                                                                                                                                                                                               |
| `DB_CONNECT_TIMEOUT_SEC` / `DB_CONNECT_TIMEOUT_SECONDS`                                      | Optional; default `10`.                                                                                                                                                                                               |
| `DB_PREPARE`                                                                                 | Optional; default enabled. Set `false` only for a transaction-mode pooler.                                                                                                                                            |
| `CORS_ORIGINS`                                                                               | Required: exactly one HTTPS origin, no path or trailing slash, matching `NEXT_PUBLIC_SITE_URL`. Production validation rejects extra origins and mismatches.                                                           |
| `COOKIE_SECURE`                                                                              | Required: `true`; production validation rejects any other value. Session cookie is also `HttpOnly` and `SameSite=Lax`.                                                                                                |
| `SESSION_COOKIE_NAME`, `SESSION_TTL_HOURS`                                                   | Optional; defaults `gdg_session` and `24`. If the cookie name is changed, set the same value in the web deployment.                                                                                                   |
| `REQUIRE_ADMIN_OTP`                                                                          | Optional; default disabled. Enable only after the required delivery path is verified.                                                                                                                                 |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`                                                  | Required for the current Supabase Storage SDK path, including signed uploads. Keep the service-role key server-only.                                                                                                  |
| `SUPABASE_PUBLIC_BUCKET`, `SUPABASE_PRIVATE_BUCKET`                                          | Optional; defaults `event-media` and `user-private`. Provision both buckets and confirm their public/private access policies.                                                                                         |
| `S3_ENDPOINT`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_BASE_URL` | Optional S3-compatible direct object provider. Set endpoint, region, and both credentials together if enabling it; it takes precedence for direct operations. Signed upload URLs still use the Supabase SDK provider. |
| `RESEND_API_KEY`, `EMAIL_FROM`                                                               | Required for transactional email. `EMAIL_FROM` must use a verified Resend sender domain.                                                                                                                              |
| `RESEND_WEBHOOK_SECRET`                                                                      | Required only when accepting authenticated Resend webhooks.                                                                                                                                                           |
| `EMAIL_REPLY_TO`, `SUPPORT_EMAIL`, `ADMIN_EMAIL`, `ADMIN_CONTACT_EMAIL`                      | Optional notification/reply addresses; configure real monitored addresses.                                                                                                                                            |
| `NEXT_PUBLIC_SITE_URL`                                                                       | Required canonical public HTTPS origin with no trailing slash; used for public links. Must equal the only `CORS_ORIGINS` entry.                                                                                       |
| `ENABLE_SWAGGER`                                                                             | Set `false`. Production validation rejects `true`; Swagger is otherwise disabled by default in production.                                                                                                            |
| `IMAGEKIT_PUBLIC_KEY`, `IMAGEKIT_PRIVATE_KEY`, `IMAGEKIT_URL_ENDPOINT`                       | Legacy configuration fields; not used by the registered Storage module. Do not configure for this deployment.                                                                                                         |

The `BOOTSTRAP_ADMIN_*` variables are one-time CLI inputs, not API runtime or web settings. For the bootstrap operation only, use a unique `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_NAME`, and strong `BOOTSTRAP_ADMIN_PASSWORD`, and set `BOOTSTRAP_ALLOW_EXECUTION=true` for that invocation. Do not reuse credentials from development or another environment. The CLI refuses to overwrite an existing account or create another active super-admin. Remove the bootstrap inputs and disable execution immediately after successful creation; rotate the initial password before normal use.

### Web (`apps/web`)

| Variable               | Production setting                                                                                                                                                                                                                                              |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `API_URL`              | Required server-only URL reachable by the Next.js build and server for NestJS, e.g. the private service URL. Next.js rewrites same-origin `/api/*` browser requests to this API. Keep the build-time and runtime values consistent; do not include credentials. |
| `NEXT_PUBLIC_SITE_URL` | Required public HTTPS site origin with no trailing slash for canonical metadata and links. This is intentionally public and must match the API's value and CORS origin at build and runtime.                                                                    |
| `SESSION_COOKIE_NAME`  | Optional; defaults to `gdg_session` and must match the API if customized.                                                                                                                                                                                       |

Do not set `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SUPABASE_URL`, or any `NEXT_PUBLIC_*` secret. Browser API calls use the same-origin Next.js proxy; the proxy target is server-side `API_URL`. The only required `NEXT_PUBLIC_*` value is the public site URL.

## Backup and restore

No automated backup job or backup script is configured in this repository. Do not assume the provider plan includes a verified backup schedule. Before production, assign an operator and schedule for manual logical backups and restore drills. Store dumps encrypted, access-controlled, and outside the repository; define retention with the data owner. A database dump does **not** back up Storage object bytes.

Use PostgreSQL client tools compatible with the Supabase server version and an administrative/direct database connection. Supply connection URLs through a protected environment/secret manager; never paste credentials into commands or logs.

```bash
umask 077
export BACKUP_FILE="gdg-aditya-$(date -u +%Y%m%dT%H%M%SZ).dump"
pg_dump --format=custom --no-owner --no-acl --schema=public \
  --file="$BACKUP_FILE" "$DIRECT_URL"
sha256sum "$BACKUP_FILE"
```

Copy the dump and checksum to encrypted, access-controlled backup storage. Record the timestamp, file size, checksum, source project, operator, and storage location without recording credentials.

For each restore drill, use a **fresh isolated recovery/staging database**, never production:

```bash
pg_restore --list "$BACKUP_FILE"
pg_restore --clean --if-exists --no-owner --no-acl \
  --dbname="$RECOVERY_DB_URL" "$BACKUP_FILE"
psql "$RECOVERY_DB_URL" -v ON_ERROR_STOP=1 \
  -c 'SELECT COUNT(*) FROM public.events' \
  -c 'SELECT COUNT(*) FROM public.registrations'
```

Then start a staging API against that database and verify `/api/v1/health/ready`, representative public reads, authentication, and CRUD. Record the drill result and elapsed time. The dump covers the application's `public` schema only; separately design and test a backup/export of Supabase Storage objects before declaring full-service recovery verified. No RPO/RTO is claimed until recurring backup and restore drills are operating.

## Production smoke test (after the reviewed permission migration in staging)

- [ ] `GET /api/v1/health/ready` returns `200`, reports `database: up`, and fails readiness when the DB is unavailable.
- [ ] Public events list and event-by-slug endpoints return expected data. Confirm these remain API reads, not browser-to-PostgREST calls.
- [ ] Admin login succeeds; inspect the session cookie for `Secure`, `HttpOnly`, `SameSite=Lax`, and correct domain/path. Confirm invalid login is rejected.
- [ ] Admin logout clears the cookie and invalidates the session; a subsequent protected request is unauthorized.
- [ ] Register a test student to a staging event, verify the registration persists, then cancel it and confirm the cancelled state and confirmation email behavior.
- [ ] As an authorized admin, create a disposable event, read it, update it, and delete/archive it. Confirm unauthorized requests cannot mutate it.
- [ ] Submit the contact form; verify the message persists and the configured Resend delivery behavior is observable.
- [ ] Upload an allowed image to the public event-media bucket, retrieve its public URL, and verify it renders. Confirm private files require a signed URL and cannot be fetched through a public URL.
- [ ] Update Site Settings and public content as an admin; verify the new values through the public settings/content endpoints and rendered site.
- [ ] Re-run the table and sequence grant queries above; confirm no `anon`/`authenticated` public grants, no change to Storage schema access, and no loss of backend database-role CRUD.
- [ ] Confirm Swagger endpoints are not exposed in production and frontend assets/network responses contain no database, storage, email, or bootstrap secrets.

The hosted database permission regression checks, live email/storage tests, and visual production-origin checks remain unverified until run in an authorized staging deployment.
