# GDG on Campus — Aditya University

Official community and event management platform for **Google Developer Groups on Campus at Aditya University**.

## Technology Stack

- **Frontend:** Next.js 15 (App Router), TypeScript, Tailwind CSS v4, shadcn/ui patterns, Motion, Lucide icons
- **Backend:** NestJS 11 (modular monolith), TypeScript, versioned REST API (`/api/v1`), Swagger (`/api/v1/docs`)
- **Database:** Supabase PostgreSQL accessed by the NestJS API through Postgres.js
- **Object storage:** Supabase Storage, with an optional Supabase S3-compatible provider
- **Email:** Resend (with persistent `EmailDeliveryLog` status tracking and safe retry — no Redis required)
- **Containers:** Docker Compose for the API and web app; local PostgreSQL is optional

> **Free platform:** Payments, Cashfree, subscriptions, and Redis/BullMQ were intentionally removed to keep the architecture simple, reliable, and zero-fee for students.

---

## Key Features

### Public Website

- **Homepage (`/`)** — Reference-inspired hero with stationary Google-colored typography, floating pill navigation (`Home`, `About`, `Events`, `Articles`, `Contact`), and **two independent continuously descending vertical masonry photo columns** (55s & 65s, seamless duplicated loop with `translateY(-50%) → translateY(0%)`, gradient edge fades, `prefers-reduced-motion` support).
- **About (`/about`)** — Mission, pillars, activities, technologies, and editable FAQ accordion.
- **Events (`/events`, `/events/[slug]`)** — Upcoming & past events, search, categories, capacity & deadline checks, **free student registration without mandatory accounts**, confirmation ID, self-service cancellation, and waitlist support.
- **Team (`/team`)** — Faculty coordinator, organizers, technical leads, design, events, and community teams.
- **Projects (`/projects`)** — Student project showcase with technologies, team members, GitHub, and live demo URLs.
- **Articles (`/articles`, `/articles/[slug]`)** — Technical blog posts with categories, author info, publication dates, and SEO metadata.
- **Announcements (`/announcements`)** — Pinned and latest chapter updates.
- **Contact (`/contact`)** — Validated contact form with honeypot spam trap and rate limiting.

### Admin Dashboard (`/admin/*`)

Unified PostgreSQL authentication with **scrypt password hashing**, **SHA-256 hashed DB sessions**, **HttpOnly SameSite=Lax cookies**, **same-origin CSRF checks**, login rate limiting, and audit logs. **No reusable auth tokens are stored in `localStorage`.**

| Route                  | Purpose                                                                | Roles                      |
| ---------------------- | ---------------------------------------------------------------------- | -------------------------- |
| `/admin/login`         | Admin/organizer/editor sign-in (+ optional OTP)                        | Public                     |
| `/admin/dashboard`     | Stats, event bar chart, recent registrations, audit log, email retries | All staff                  |
| `/admin/events`        | Publish, open/close reg, cancel, archive events                        | `SUPER_ADMIN`, `ORGANIZER` |
| `/admin/events/new`    | Create event with deadline, capacity, waitlist toggle                  | `SUPER_ADMIN`, `ORGANIZER` |
| `/admin/registrations` | Search, filter, check-in toggle, CSV export                            | `SUPER_ADMIN`, `ORGANIZER` |
| `/admin/team`          | CRUD for chapter team profiles                                         | `SUPER_ADMIN`, `EDITOR`    |
| `/admin/projects`      | CRUD for student projects                                              | `SUPER_ADMIN`, `EDITOR`    |
| `/admin/articles`      | CRUD for technical articles & SEO fields                               | `SUPER_ADMIN`, `EDITOR`    |
| `/admin/announcements` | CRUD for pinned chapter announcements                                  | All staff                  |
| `/admin/settings`      | Live CMS editor for **collage photos**, profile, FAQs                  | `SUPER_ADMIN`, `EDITOR`    |
| `/admin/users`         | Create/deactivate accounts & assign roles                              | `SUPER_ADMIN`              |

---

## Local Development

### 1. Environment Configuration

```bash
cp .env.example .env
```

Review `.env.example`. `DATABASE_URL` must point to a database with the application schema; `DIRECT_URL` is only for one-off administrative operations. Storage, email, and production configuration are documented in [`DEPLOYMENT_READINESS.md`](./DEPLOYMENT_READINESS.md).

### 2. Start PostgreSQL (Docker)

```bash
docker compose --profile local-db up -d postgres
```

The local PostgreSQL container starts empty. The SQL files under `supabase/migrations/` are additive updates, not a clean-database bootstrap. Use a prepared development database; review and apply schema SQL deliberately rather than running Prisma migrations.

### 3. Install dependencies

```bash
pnpm install
```

### 4. Run Dev Servers

```bash
pnpm dev
```

- Frontend: `http://localhost:3000`
- Admin Dashboard: `http://localhost:3000/admin/login`
- Backend API: `http://localhost:3001/api/v1`
- Swagger Docs (development only when enabled): `http://localhost:3001/api/v1/docs`

### Full Stack via Docker Compose

```bash
docker compose up --build
```

---

## Verification Commands

```bash
pnpm --filter @gdg/types build
pnpm --filter @gdg/api build
pnpm --filter @gdg/api test
pnpm --filter @gdg/web typecheck
pnpm --filter @gdg/web build
```

---

## Production Deployment Notes

1. Configure the API, web, Supabase Storage, Resend, and exact production origin as described in [`DEPLOYMENT_READINESS.md`](./DEPLOYMENT_READINESS.md).
2. The Next.js server uses server-only `API_URL` to proxy browser API requests same-origin. Do not set `NEXT_PUBLIC_API_URL`.
3. Configure `COOKIE_SECURE=true`, database TLS, and `ENABLE_SWAGGER=false`; production config validation checks cookie security, CORS origin, and Swagger.
4. Review the additive Supabase SQL migrations before applying. The public-role permission migration is not automatically executed.
5. Follow [`docs/OPERATIONS_AND_RECOVERY.md`](./docs/OPERATIONS_AND_RECOVERY.md) for manual database backups and isolated restore drills. No automated backup job is configured here.
