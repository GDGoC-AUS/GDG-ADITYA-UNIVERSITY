# Email Operations & Deployment Guide

Transactional email for **GDG on Campus — Aditya University** uses:

- **Provider:** Resend (`gdgaus.devs.dev`, verified, sending enabled)
- **Sender (`EMAIL_FROM`):** `GDG on Campus Aditya University <notifications@gdgaus.devs.dev>`
- **Reply-To / Support (`EMAIL_REPLY_TO` / `SUPPORT_EMAIL`):** `gdgaus.support@gmail.com`
- **Admin notifications (`ADMIN_EMAIL`):** `gdgaus.admin@gmail.com`
- **Reliability:** PostgreSQL-backed transactional outbox in `public.email_delivery_logs` + webhook deduplication in `public.email_webhook_events`

## 1. Database Migration

Apply [20261228000000_email_outbox_and_webhooks.sql](../supabase/migrations/20261228000000_email_outbox_and_webhooks.sql) to the production Supabase project (`isssufbqfzgimypkyrdc`) in **autocommit mode** (Supabase SQL Editor default) because `ALTER TYPE "EmailStatus" ADD VALUE IF NOT EXISTS` cannot run inside the same transaction as statements referencing new enum values.

The migration is additive only and keeps RLS enabled with `anon`/`authenticated` privileges revoked.

## 2. Environment Variables (Render Backend)

| Variable                       | Required            | Default                    | Purpose                                                                 |
| ------------------------------ | ------------------- | -------------------------- | ----------------------------------------------------------------------- |
| `RESEND_API_KEY`               | Yes                 | —                          | Resend sending key (already configured on Render)                       |
| `EMAIL_FROM`                   | Yes                 | —                          | `GDG on Campus Aditya University <notifications@gdgaus.devs.dev>`       |
| `EMAIL_REPLY_TO`               | Yes                 | `SUPPORT_EMAIL`            | `gdgaus.support@gmail.com`                                              |
| `SUPPORT_EMAIL`                | Yes                 | `gdgaus.support@gmail.com` | Footer & contact-form inbox                                             |
| `ADMIN_EMAIL`                  | Yes                 | `ADMIN_CONTACT_EMAIL`      | Internal registration/cancellation/security alerts                      |
| `ADMIN_CONTACT_EMAIL`          | Yes                 | `ADMIN_EMAIL`              | Fallback admin inbox                                                    |
| `RESEND_WEBHOOK_SECRET`        | Yes (for webhooks)  | —                          | Resend Svix signing secret (`whsec_...`)                                |
| `EMAIL_WORKER_SECRET`          | Yes (for scheduler) | —                          | High-entropy shared secret for `POST /api/v1/internal/email-worker/run` |
| `EMAIL_REMINDER_WINDOWS_HOURS` | No                  | `24,2`                     | Comma-separated lead times (hours) before event start                   |
| `EMAIL_MAX_ATTEMPTS`           | No                  | `5`                        | Maximum bounded retry attempts before `DEAD_LETTER`                     |
| `EMAIL_BATCH_SIZE`             | No                  | `25`                       | Maximum outbox jobs claimed per worker tick (`1–100`)                   |

Never place any of these secrets in Vercel frontend variables or commit them to Git.

## 3. Resend Webhook Setup

After deploying the updated API and applying the database migration:

1. In Resend Dashboard → **Webhooks** → **Add Webhook**:
   - **Endpoint URL:** `https://gdg-aditya-api.onrender.com/api/v1/webhooks/resend`
   - **Events:**
     - `email.sent`
     - `email.delivered`
     - `email.delivery_delayed`
     - `email.bounced`
     - `email.complained`
     - `email.failed`
2. Copy the generated signing secret (`whsec_...`) into Render's `RESEND_WEBHOOK_SECRET` env var.
3. The controller verifies Svix HMAC-SHA256 signatures against the **raw request body**, rejects timestamps skewed by more than 5 minutes, and deduplicates events by `svix-id` in `public.email_webhook_events`.

## 4. External Scheduler Setup (Render Free Tier)

Because Render Free services sleep when idle, an in-process timer alone is **not** sufficient for reliable retries and event reminders. Configure an external free scheduler (for example **cron-job.org** or a **GitHub Actions scheduled workflow**) to run every **15 minutes**:

- **Method:** `POST`
- **URL:** `https://gdg-aditya-api.onrender.com/api/v1/internal/email-worker/run`
- **Header:** `X-Worker-Secret: <EMAIL_WORKER_SECRET>` (or `Authorization: Bearer <EMAIL_WORKER_SECRET>`)
- **Timeout:** `60s` (accounts for Render Free cold start)
- **Body (optional):** `{ "runOutbox": true, "runReminders": true, "limit": 25 }`

The endpoint fails closed:

- Returns `503 Service Unavailable` if `EMAIL_WORKER_SECRET` is not set.
- Returns `401 Unauthorized` if the secret is missing or invalid (constant-time SHA-256 comparison).

> Scheduled retries and automated 24h/2h reminders are **not live** until the migration is applied, `EMAIL_WORKER_SECRET` is set on Render, and the external cron trigger is enabled and verified.

## 5. Templates (17 Total)

All templates live in a single source of truth: [email-templates.ts](../apps/api/src/auth/email-templates.ts).

1. `registration_confirmation`
2. `registration_waitlisted`
3. `waitlist_promoted`
4. `registration_cancelled`
5. `event_cancelled`
6. `event_updated`
7. `event_reminder`
8. `admin_registration_notification`
9. `admin_cancellation_notification`
10. `contact_acknowledgement`
11. `contact_notification`
12. `email_verification`
13. `password_reset`
14. `admin_otp`
15. `security_notification`
16. `team_invitation`
17. `notification`

## 6. Privacy & Retry Rules

- Student emails are sent **individually** (`to: [singleRecipient]`); CC/BCC are never used for bulk event emails.
- Sensitive messages (OTP, password reset, email verification, registration confirmation with cancellation link) clear `html_body`/`text_body` from `email_delivery_logs` after acceptance or dead-lettering, and never store tokens/codes in `payload`.
- Admin `GET /api/v1/dashboard/email-logs` also redacts legacy sensitive payload fields (`text`, `html`, `code`, `otp`, `token`, `resetUrl`, `verificationUrl`, `cancellationUrl`).
- Transient failures (`408`, `425`, `429`, `5xx`, network/timeouts) retry with exponential backoff (`1m`, `5m`, `15m`, `60m`, `4h`, capped at `6h`) up to `EMAIL_MAX_ATTEMPTS`, then transition to `DEAD_LETTER`.
- Permanent failures (`400`, `401`, `403`, `404`, `422`, invalid recipient) go straight to `DEAD_LETTER`.
- `BOUNCED` and `COMPLAINED` messages are never retried.
