# AI Lead Management

A small lead management system for a sales team. You can create, view, update and delete leads (name, email, phone, company, message) and track each lead's status (New → Contacted → Qualified → Closed). An AI provider (Google Gemini) analyses each incoming lead and returns structured JSON: a Hot / Warm / Cold rating, a short summary and a recommended next action. The app also integrates one third-party service. The project is being built in small, verified steps; see [Build progress](#build-progress).

## Tech stack

| Choice | Why |
| --- | --- |
| **Next.js 16** (App Router, TypeScript strict) | UI and REST API (route handlers) in one deployable app, with end-to-end types. |
| **PostgreSQL 16** | Relational data with real constraints suits leads and status history; runs locally in Docker. |
| **Prisma 7** + `@prisma/adapter-pg` | Type-safe queries and versioned migrations; v7 talks to Postgres through the standard `pg` driver (no Rust engine binary). |
| **Zod 4** | One schema gives runtime validation of untrusted input *and* the TypeScript type. |
| **Vitest 5** | Fast, ESM-native test runner that handles TypeScript without extra config. |
| **Tailwind CSS 4** | Quick, consistent styling without a component library; UI polish isn't the focus. |
| **Google Gemini** (Step 4) | AI provider for lead analysis with structured JSON output. |

## Prerequisites

- **Node.js 22** (run `nvm use` to pick it up from `.nvmrc`). The app runs on Node ≥ 20.19, but the test runner (Vitest 5) needs Node ≥ 22.12.
- **Docker** (for the local PostgreSQL database)

## Setup

```bash
cp .env.example .env     # 1. create your local env file (must exist before npm install)
docker compose up -d     # 2. start PostgreSQL 16 on localhost:5432
npm install              # 3. install dependencies (also runs `prisma generate`)
npm run dev              # 4. start the app on http://localhost:3000
```

Then open <http://localhost:3000/api/health>. You should see:

```json
{ "success": true, "data": { "status": "ok", "database": "up" } }
```

> **Why `.env` comes before `npm install`:** the `postinstall` script runs `prisma generate`, and Prisma 7's config (`prisma.config.ts`) refuses to load when `DATABASE_URL` is not set.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Start the development server on port 3000. |
| `npm run build` | Generate the Prisma client, then build for production. |
| `npm start` | Serve the production build. |
| `npm run lint` | Run ESLint. |
| `npm run typecheck` | Generate Next.js route types, then type-check with `tsc --noEmit`. |
| `npm test` | Run the test suite once. |
| `npm run test:watch` | Run tests in watch mode. |
| `npm run db:migrate` | Create and apply a migration in development (`prisma migrate dev`). |
| `npm run db:deploy` | Apply pending migrations in production (`prisma migrate deploy`). |
| `postinstall` | Runs `prisma generate` automatically after `npm install`. |

## Environment variables

Defined and validated in [src/lib/env.ts](src/lib/env.ts). Invalid or missing values fail with an error that names the variable but never prints its value.

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection string (`postgres://` or `postgresql://`). The default in `.env.example` matches `docker-compose.yml`. |
| `NODE_ENV` | No | `development` \| `test` \| `production`. Set automatically by Next.js and Vitest; defaults to `development`. |

`.env` is git-ignored. Only `.env.example` (no real secrets) is committed.

## API conventions

Every API route returns the same envelope, so clients handle responses in one place:

```jsonc
// success
{ "success": true, "data": { /* ... */ } }

// error
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "…", "retryable": false, "details": [{ "field": "email", "message": "…" }] } }
```

- Clients branch on `error.code`, never on `message`.
- `retryable: true` means the same request may succeed later (e.g. the database was briefly down).
- Unexpected errors return a generic `500 INTERNAL_ERROR`; stack traces, SQL and customer data never reach the client. In production, server logs record only the error type, because database driver messages can contain customer data.

| Endpoint | Responses |
| --- | --- |
| `GET /api/health` | `200` database reachable · `503 DATABASE_UNAVAILABLE` (retryable) when it isn't (5 s connection timeout) |

## Folder structure

```text
.
├── prisma/
│   └── schema.prisma          # database schema (models arrive in Step 2)
├── prisma.config.ts           # Prisma CLI config: schema, migrations, DATABASE_URL
├── src/
│   ├── app/
│   │   ├── api/health/route.ts  # GET /api/health
│   │   ├── layout.tsx
│   │   └── page.tsx             # placeholder home page
│   ├── generated/prisma/      # generated Prisma client (git-ignored)
│   └── lib/
│       ├── api-response.ts    # successResponse / errorResponse helpers
│       ├── db.ts              # shared PrismaClient (pg driver adapter)
│       ├── env.ts             # Zod-validated environment config
│       └── errors.ts          # AppError + error → HTTP response mapping
├── docs/
│   └── AI_USAGE.md            # AI tools used, per step
├── docker-compose.yml         # local PostgreSQL 16
└── vitest.config.mts
```

## Build progress

- [x] **Step 1:** Project setup (Next.js, Prisma 7 + PostgreSQL, env validation, API error format, health check, tests)
- [ ] **Step 2:** Lead model + CRUD API
- [ ] **Step 3:** Leads UI
- [ ] **Step 4:** Gemini AI analysis
- [ ] **Step 5:** Third-party integration
- [ ] **Step 6:** Tests / CI hardening
- [ ] **Step 7:** Deployment + final docs

## AI usage

AI tools were permitted for this assessment. See [docs/AI_USAGE.md](docs/AI_USAGE.md) for what was used in each step and how its output was reviewed.
