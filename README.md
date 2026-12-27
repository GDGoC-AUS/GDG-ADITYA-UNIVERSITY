# GDG on Campus — Aditya University

Official community and event management platform for **Google Developer Groups on Campus at Aditya University**.

## Technology Stack

- **Frontend:** Next.js 15 (App Router), TypeScript, Tailwind CSS v4, shadcn/ui patterns, Motion, Lucide icons
- **Backend:** NestJS 11 (modular monolith), TypeScript, versioned REST API (`/api/v1`), Swagger (`/api/v1/docs`)
- **Database:** PostgreSQL 16 + Prisma ORM + versioned SQL migrations
- **Email:** Resend (with persistent `EmailDeliveryLog` status tracking and safe retry — no Redis required)
- **Containers:** Docker Compose (`postgres`, `api`, `web`)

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

Review and customize `DATABASE_URL`, `DIRECT_URL`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, and optional `RESEND_API_KEY` / `EMAIL_FROM`.

### 2. Start PostgreSQL (Docker)

```bash
docker compose up -d postgres
```

### 3. Install, Migrate & Seed

```bash
pnpm install
pnpm db:generate
pnpm exec prisma migrate deploy --schema=./prisma/schema.prisma
SEED_SAMPLE_CONTENT=true pnpm db:seed
```

See [`prisma/MIGRATION_STRATEGY.md`](./prisma/MIGRATION_STRATEGY.md) for safe non-destructive upgrades of existing Supabase databases.

### 4. Run Dev Servers

```bash
pnpm dev
```

- Frontend: `http://localhost:3000`
- Admin Dashboard: `http://localhost:3000/admin/login`
- Backend API: `http://localhost:3001/api/v1`
- Swagger Docs: `http://localhost:3001/api/v1/docs`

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

1. Deploy PostgreSQL 16+ with automated backups and run `prisma migrate deploy`.
2. Deploy `apps/api` and `apps/web` behind a **same-origin reverse proxy** (or set `API_URL` on Next.js to proxy `/api/v1/*`) so `HttpOnly` `gdg_session` cookies work cleanly with `COOKIE_SECURE=true`.
3. Configure `RESEND_API_KEY`, `EMAIL_FROM`, and `ADMIN_CONTACT_EMAIL` for live confirmation, cancellation, reminder, and contact notifications.
4. Set `NODE_ENV=production` and leave `ENABLE_SWAGGER=false` unless explicitly needed.
5. Replace the clearly labeled placeholder SVG files in `/admin/settings` (`collage_photos`) with authorized Aditya University GDG community photographs.
