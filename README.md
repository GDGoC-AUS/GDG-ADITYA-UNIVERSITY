# GDG on Campus - Aditya University Event Management Platform

> **Phase 1: Production-Grade Monorepo Foundation**  
> A high-performance, modular, and scalable monorepo architecture engineered for Google Developer Groups (GDG) on Campus at Aditya University.

---

## 🚀 Overview

This repository hosts the event-management platform for the GDG on Campus Aditya University chapter. The platform is designed to handle community events, hackathons, speaker sessions, registrations, check-ins, judging, and certificates.

Phase 1 provides the solid, production-grade foundation for the entire ecosystem:

- Strict **TypeScript** across the entire stack.
- **Turborepo** + **pnpm** monorepo workspace orchestration.
- **Next.js 15** (App Router, Tailwind CSS, shadcn/ui) for the frontend web application.
- **NestJS** (Modular REST API, Global `/api` prefix, ValidationPipe, Helmet, CORS, Swagger) for the backend.
- **Prisma ORM** configured for PostgreSQL & Supabase (connection pooling + direct URL support).
- **Docker** & **Docker Compose** containerized environments.
- **GitHub Actions** CI pipeline for automated linting, type-checking, testing, and production builds.

---

## 🏗️ Architecture & Repository Structure

```
GDG-ADITYA-UNIVERSITY/
├── apps/
│   ├── web/                     # Next.js frontend application
│   │   ├── src/
│   │   │   ├── app/             # App Router pages & layouts
│   │   │   ├── components/ui/   # shadcn/ui components (Button, Card, Badge)
│   │   │   └── lib/             # API client & utility functions
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── next.config.ts
│   │
│   └── api/                     # NestJS REST API backend
│       ├── src/
│       │   ├── config/          # Environment configuration & validation
│       │   ├── health/          # Health module (GET /api/health, GET /api/version)
│       │   ├── prisma/          # PrismaService with connection lifecycle management
│       │   ├── app.module.ts
│       │   └── main.ts          # Global prefix /api, CORS, Helmet, ValidationPipe
│       ├── test/                # E2E test suites (Jest + Supertest)
│       ├── package.json
│       ├── tsconfig.json
│       └── nest-cli.json
│
├── packages/
│   ├── config/                  # Shared TypeScript configuration presets
│   ├── types/                   # Shared TypeScript models, contracts & DTOs
│   └── eslint-config/           # Shared ESLint rules across apps
│
├── prisma/
│   └── schema.prisma            # Supabase PostgreSQL schema with direct connection support
│
├── .github/
│   └── workflows/
│       └── ci.yml               # Automated CI (Install, Lint, Typecheck, Test, Build)
│
├── docker/
│   ├── Dockerfile.web           # Multi-stage production Dockerfile for Next.js
│   └── Dockerfile.api           # Multi-stage production Dockerfile for NestJS
├── docker-compose.yml           # Compose for local development (api, web, redis, postgres)
├── .env.example                 # Documented environment variable template
├── pnpm-workspace.yaml          # Monorepo workspace definition
├── turbo.json                   # Turborepo task pipeline configuration
├── package.json                 # Monorepo root scripts & dev dependencies
└── README.md                    # Project documentation
```

---

## 🛠️ Technology Stack

| Domain           | Technology                                                                                                           | Description                                           |
| :--------------- | :------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------- |
| **Monorepo**     | [pnpm](https://pnpm.io/) + [Turborepo](https://turbo.build/)                                                         | High-speed dependency management and task execution   |
| **Frontend**     | [Next.js 15](https://nextjs.org/) + [React 19](https://react.dev/)                                                   | React framework using App Router                      |
| **Styling**      | [Tailwind CSS](https://tailwindcss.com/) + [shadcn/ui](https://ui.shadcn.com/)                                       | Modern utility-first CSS and accessible UI primitives |
| **Backend**      | [NestJS](https://nestjs.com/)                                                                                        | Modular Node.js framework for scalable REST APIs      |
| **Language**     | [TypeScript](https://www.typescriptlang.org/) (Strict Mode)                                                          | Strict typing across all packages and applications    |
| **Database**     | [Prisma ORM](https://www.prisma.io/) + [PostgreSQL](https://www.postgresql.org/) / [Supabase](https://supabase.com/) | Type-safe database client and migrations              |
| **Async Queues** | [Redis](https://redis.io/) (BullMQ ready)                                                                            | In-memory store for async workers and queuing         |
| **DevOps**       | [Docker](https://www.docker.com/) + [GitHub Actions](https://github.com/features/actions)                            | Multi-stage containerization & CI validation          |

---

## ⚙️ Environment Variables

Copy `.env.example` to create your local `.env` file:

```bash
cp .env.example .env
```

### Key Configuration Variables:

```env
# Application Ports & Environment
NODE_ENV=development
PORT=3001

# Database (Supabase / PostgreSQL)
DATABASE_URL="postgresql://postgres:[PASSWORD]@db.[REF].supabase.co:6543/postgres?pgbouncer=true"
DIRECT_URL="postgresql://postgres:[PASSWORD]@db.[REF].supabase.co:5432/postgres"

# Supabase Auth & Storage API
NEXT_PUBLIC_SUPABASE_URL="https://[REF].supabase.co"
NEXT_PUBLIC_SUPABASE_ANON_KEY="your-supabase-anon-key"
SUPABASE_SERVICE_ROLE_KEY="your-supabase-service-role-key"

# Redis (BullMQ queue backend)
REDIS_URL="redis://localhost:6379"

# API Endpoints
API_URL="http://localhost:3001"
NEXT_PUBLIC_API_URL="http://localhost:3001"
CORS_ORIGINS="http://localhost:3000,http://127.0.0.1:3000"
```

---

## 🚀 Getting Started

### 1. Prerequisites

- **Node.js** >= `v22.0.0`
- **pnpm** >= `v11.0.0` (Run `corepack enable` or `npm i -g pnpm`)

### 2. Installation

Install dependencies across all workspaces:

```bash
pnpm install
```

### 3. Generate Prisma Client

```bash
pnpm db:generate
```

### 4. Build Shared Packages

```bash
pnpm --filter @gdg/types build
```

---

## 💻 Development Commands

| Command                      | Action                                                                        |
| :--------------------------- | :---------------------------------------------------------------------------- |
| `pnpm dev`                   | Starts both Frontend (`:3000`) and Backend (`:3001`) in hot-reload watch mode |
| `pnpm --filter @gdg/web dev` | Starts only Next.js frontend (`http://localhost:3000`)                        |
| `pnpm --filter @gdg/api dev` | Starts only NestJS backend (`http://localhost:3001/api`)                      |
| `pnpm build`                 | Compiles and builds all packages, frontend, and backend                       |
| `pnpm lint`                  | Runs ESLint across all apps and packages                                      |
| `pnpm typecheck`             | Runs `tsc --noEmit` to verify strict TypeScript types                         |
| `pnpm test`                  | Runs unit and E2E test suites                                                 |
| `pnpm format:check`          | Checks formatting with Prettier                                               |
| `pnpm format:write`          | Formats all codebase files with Prettier                                      |

---

## 🔌 API Endpoints & Verification

When the backend is running (`http://localhost:3001`):

- **Health Check**: `GET http://localhost:3001/api/health`
  ```json
  {
    "status": "ok",
    "service": "gdg-aditya-api",
    "version": "0.1.0",
    "environment": "development",
    "uptimeSeconds": 45,
    "timestamp": "2026-09-15T06:00:00.000Z"
  }
  ```
- **API Version Info**: `GET http://localhost:3001/api/version`
- **Interactive Swagger Docs**: `http://localhost:3001/api/docs`

---

## 🐳 Running with Docker

You can run the entire stack locally with Docker Compose:

```bash
# Start all services (Next.js, NestJS, Redis, PostgreSQL)
docker compose up --build

# Run in detached mode
docker compose up -d

# Stop all containers
docker compose down
```

Services exposed:

- **Frontend**: `http://localhost:3000`
- **API**: `http://localhost:3001/api`
- **Swagger Docs**: `http://localhost:3001/api/docs`
- **Redis**: `localhost:6379`
- **PostgreSQL**: `localhost:5432`

---

## 🧪 Testing

```bash
# Run all unit tests
pnpm test

# Run backend E2E tests
pnpm --filter @gdg/api test:e2e

# Run test coverage
pnpm --filter @gdg/api test:cov
```

---

## 🛡️ Security & Production Readiness

- **CORS**: Strict allowed origins matched against environment variables.
- **Helmet**: Adds secure HTTP headers to all incoming/outgoing backend traffic.
- **Validation**: Strict `ValidationPipe` stripping any non-whitelisted payloads.
- **Secrets**: Completely externalized via environment variables; never hardcoded or committed to version control.
- **Database Pooling**: Configured for Supabase connection pooler (`pgbouncer`) with direct connection fallback for migrations.

---

## 📋 CI / CD Workflow

GitHub Actions runs on every push and pull request to `main`, `master`, and `develop`:

1. Checks out repository and configures pnpm cache.
2. Installs dependencies (`pnpm install --frozen-lockfile`).
3. Verifies Prettier code formatting.
4. Generates Prisma client.
5. Runs ESLint across all projects.
6. Runs TypeScript type checking.
7. Executes unit & E2E tests.
8. Builds production bundles for Next.js frontend and NestJS backend.
