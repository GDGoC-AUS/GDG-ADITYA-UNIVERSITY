# Operations, Backup & Recovery Runbook

## 1. Recovery Objectives (Proposed Targets)

- **RPO (Recovery Point Objective):** 24 hours (daily automated backups on supported Supabase plans, plus pre-release manual `pg_dump`).
- **RTO (Recovery Time Objective):** 2 hours (restore into an isolated database, verify row counts and health checks, switch `DATABASE_URL`).

> **Important:** Do **not** restore over the live production database. Always restore into an isolated staging/recovery database first, validate, then promote.

## 2. Manual Logical Backup (Using `DIRECT_URL`)

```bash
# Never commit backup files or pass secrets inline in shared logs.
export BACKUP_FILE="gdg-aditya-$(date -u +%Y%m%dT%H%M%SZ).dump"
pg_dump "$DIRECT_URL" --format=custom --no-owner --no-privileges --file="$BACKUP_FILE"
```

## 3. Non-Production Restore Drill

```bash
# Restore ONLY into an isolated disposable database!
pg_restore --clean --if-exists --no-owner --no-privileges --dbname="$RECOVERY_DB_URL" "$BACKUP_FILE"
psql "$RECOVERY_DB_URL" -c "SELECT COUNT(*) FROM events; SELECT COUNT(*) FROM registrations;"
```

Once verified, record the drill timestamp in `site_settings` (`key = 'backup_status'`) so the **Admin → Operations** dashboard displays the actual verified status instead of `Not verified`.

## 4. Deployment Rollback Procedure

1. Redeploy the previous known-good Docker image tag / Git commit on the host.
2. Verify `GET /api/v1/health/ready` returns HTTP `200` with `"database": "up"`.
3. Inspect recent 4xx/5xx counts and `email_delivery_logs` in `/admin/operations`.
4. Avoid destructive SQL rollbacks; apply additive forward fixes unless restoring from a verified backup.

## 5. Operational Inboxes

- Support / Reply-To: `gdgaus.support@gmail.com`
- Admin / Security Alerts: `gdgaus.admin@gmail.com`
- Note: Verify a custom sending domain in Resend and set `EMAIL_FROM` before enabling student-facing email delivery in production.
