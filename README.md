# AI Lead Management System

A full-stack sales lead management system built with **Next.js 16**, **PostgreSQL**, **Prisma 7**, **Zod 4**, **Google Gemini**, and **HubSpot CRM**.

- Create, view, search, filter, update, and delete sales leads
- Enforce a strict status pipeline (`New → Contacted → Qualified → Closed`)
- Analyze leads in the background with **Google Gemini** (`HOT` / `WARM` / `COLD`, summary, reason, recommended next step)
- Sync contacts to **HubSpot CRM** manually or automatically when a lead is rated `HOT`
- View the complete, unlisted documentation page directly at **`http://localhost:3000/docs`** (not linked in the app navigation)

---

## Screenshots

| Dark theme (default) | Light theme |
| --- | --- |
| ![Leads dashboard, dark theme](public/docs/screenshots/dashboard-dark.png) | ![Leads dashboard, light theme](public/docs/screenshots/dashboard-light.png) |
| ![Lead detail with AI analysis card and pipeline actions](public/docs/screenshots/lead-detail.png) | ![Lead form showing duplicate-email validation error](public/docs/screenshots/lead-form-errors.png) |

---

## Quick Start (Follow Along)

### Prerequisites

- **Node.js 22+** (run `nvm use` to match `.nvmrc`)
- A **PostgreSQL** database: either a hosted **Prisma Postgres** URL (no Docker required) or Docker Desktop for local Postgres

### Step 1: Create your `.env` file

> Create `.env` **before** `npm install` — `postinstall` runs `prisma generate`, and Prisma 7 requires `DATABASE_URL` to load `prisma.config.ts`.

```bash
cp .env.example .env
```

Open `.env` and fill in your values:
- `DATABASE_URL` — your hosted Prisma Postgres `postgres://` URL (or keep the default if using Docker)
- `GEMINI_API_KEY` — optional for boot, required for AI analysis ([get one](https://aistudio.google.com/apikey))
- `HUBSPOT_ACCESS_TOKEN` — optional for boot, required for HubSpot sync (private app token / service key with contacts read & write)

### Step 2: Start PostgreSQL *(skip if using a hosted database)*

```bash
docker compose up -d
```

### Step 3: Install dependencies & apply database migrations

```bash
npm install
npm run db:deploy
```

### Step 4: Start the app

```bash
npm run dev
```

Open:
- **App:** <http://localhost:3000>
- **API health check:** <http://localhost:3000/api/health>
- **Standalone docs page:** <http://localhost:3000/docs>

### Step 5: Load demo leads *(optional)*

In a second terminal while the app is running:

```bash
npm run seed:demo
```

This adds 8 fictional demo leads through the real API (safe to re-run).

---

## Environment Variables

Validated in [src/lib/env.ts](src/lib/env.ts). Errors name the variable but never print secret values.

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection string (`postgres://` or `postgresql://`). Works with hosted Prisma Postgres or `docker-compose.yml`. |
| `GEMINI_API_KEY` | For AI analysis | Google Gemini API key. Without it, the app still runs and analyses record `CONFIG_ERROR`. |
| `GEMINI_MODEL` | No | Any Gemini 3.x text model. Defaults to `gemini-3.5-flash-lite`. |
| `HUBSPOT_ACCESS_TOKEN` | For HubSpot sync | HubSpot private app token or service key with contacts read/write access. Without it, syncs record `CONFIG_ERROR`. |
| `NODE_ENV` | No | `development` \| `test` \| `production`. Set automatically by Next.js and Vitest. |

`.env` is git-ignored. Only `.env.example` (no real secrets) is committed.

---

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Start the dev server on `http://localhost:3000` |
| `npm run build` | Generate Prisma client and build for production |
| `npm start` | Serve the production build |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Run `next typegen` and `tsc --noEmit` |
| `npm test` | Run unit tests (no database required) |
| `npm run test:watch` | Run unit tests in watch mode |
| `npm run test:int` | Run integration tests against `DATABASE_URL` (cleans up its own test rows) |
| `npm run db:migrate` | Create and apply a migration in development |
| `npm run db:deploy` | Apply pending migrations to a database |
| `npm run seed:demo` | Seed 8 demo leads through the running API |

---

## How It Works

### Architecture

A single Next.js App Router project serves both the UI and the JSON REST API. The UI uses the exact same REST endpoints through `api-client.ts` and SWR.

```text
route handler (src/app/api/**/route.ts)    thin HTTP layer: validate -> call service -> respond
  -> Zod schemas (src/features/*/schemas.ts)   shared between API and UI
  -> services (src/features/*/server/*.ts)     pipeline rules, concurrency, Gemini AI, HubSpot
  -> Prisma 7 + PostgreSQL (src/lib/db.ts)     unique indexes + SQL CHECK constraints
errors -> AppError -> withErrorHandling()      one consistent JSON error envelope
```

### AI Lead Analysis (Google Gemini)

```text
POST /api/leads -> lead saved + PENDING analysis queued -> 201 returned immediately
                   after(): PENDING -> PROCESSING -> Gemini -> COMPLETED or FAILED
                   if category === "HOT": auto-syncs to HubSpot via syncLeadNow()
                   UI polls every 2 seconds while running
```

- **Structured JSON output:** One Zod schema in [gemini.ts](src/features/analysis/server/gemini.ts) generates Gemini's JSON schema and re-validates the response before saving.
- **Privacy first:** Only `company`, email domain, `phoneProvided` (boolean), and `message` are sent to Gemini—never names, full emails, or phone numbers.
- **Prompt-injection safety:** Untrusted lead text is sent as a separate JSON payload, never interpolated into system instructions.
- **Traceable history:** Every run is stored in `lead_analyses`; failed retries never overwrite the lead's last good result.
- **Smart re-analysis:** SHA-256 input hashing skips AI calls when only name, phone, or status changed.

### Third-Party Integration (HubSpot CRM)

- **Manual & automatic sync:** `POST /api/leads/:id/sync` queues a sync (`202`), and completed `HOT` AI analyses trigger automatic sync via `syncLeadNow()`.
- **Email-based upsert:** Updates by stored `externalId`, or searches HubSpot by email before creating a new contact.
- **No-op detection:** A SHA-256 hash of synced contact properties skips provider calls when nothing changed (`NO_CHANGE`).
- **Audit trail:** Current state lives in `lead_integrations`; every attempt is appended to `integration_events` with HTTP status, duration, retryability, and a safe error code (never raw provider errors).
- **Fields sent:** Standard contact properties (`email`, `firstname`, `lastname`, `phone`, `company`). The lead message and local status stay in PostgreSQL.

---

## API Reference

Every route returns one consistent envelope:

```json
{ "success": true, "data": { ... } }
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "...", "retryable": false, "details": [...] } }
```

| Method | Path | What it does | Status |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Checks database connectivity | `200`, `503` |
| `GET` | `/api/leads` | List leads (`status`, `category`, `q`, `page`, `pageSize`) | `200`, `400` |
| `POST` | `/api/leads` | Create lead (always `NEW`) and queue AI analysis | `201`, `400`, `409`, `413` |
| `GET` | `/api/leads/:id` | Get one lead with AI analysis & HubSpot sync state | `200`, `400`, `404` |
| `PATCH` | `/api/leads/:id` | Update fields or status; re-analyzes if AI input changed | `200`, `400`, `404`, `409`, `413` |
| `DELETE` | `/api/leads/:id` | Delete lead and cascade history/sync rows | `200`, `400`, `404` |
| `POST` | `/api/leads/:id/analyze` | Manually re-run Gemini analysis | `202`, `400`, `404`, `409` |
| `GET` | `/api/leads/:id/analyses` | Get analysis history (newest 20 runs) | `200`, `400`, `404` |
| `POST` | `/api/leads/:id/sync` | Queue a HubSpot contact sync | `202`, `400`, `404`, `409` |

Full error codes, `curl` examples, and database CHECK constraints are documented at **`/docs`** (when running the app).

---

## Folder Structure

```text
.
├── prisma/
│   ├── migrations/              # versioned SQL migrations + 13 CHECK constraints
│   └── schema.prisma            # leads, lead_analyses, lead_integrations, integration_events
├── public/docs/screenshots/     # screenshots shared by README.md and /docs
├── scripts/seed-demo.mjs        # seeds 8 fictional demo leads via the API
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── health/route.ts
│   │   │   └── leads/
│   │   │       ├── route.ts
│   │   │       └── [id]/
│   │   │           ├── route.ts
│   │   │           ├── analyze/route.ts
│   │   │           ├── analyses/route.ts
│   │   │           └── sync/route.ts
│   │   ├── docs/page.tsx        # unlisted single-page documentation route (/docs)
│   │   ├── leads/new/page.tsx
│   │   ├── leads/[id]/page.tsx
│   │   ├── layout.tsx
│   │   ├── globals.css
│   │   └── page.tsx
│   ├── components/              # theme toggle and shared UI primitives
│   ├── features/
│   │   ├── analysis/            # Gemini client, prompt, service, analysis UI
│   │   ├── integrations/        # HubSpot client, sync service, types
│   │   └── leads/               # Zod schemas, status pipeline, API client, service, UI
│   └── lib/                     # env, db, error classification, HTTP & response helpers
├── tests/
│   ├── api/                     # leads, analysis, and HubSpot integration tests
│   ├── db/                      # schema & constraint integration tests
│   └── setup/                   # env loading & DB warm-up
└── docs/AI_USAGE.md             # AI tools used per build step
```

---

## Known Limitations

- **No authentication:** Anyone who can reach the app can read and modify leads. Add login and role-based access before storing real customer data.
- **In-process background tasks:** AI analysis and HubSpot sync run via Next.js `after()`. If the server restarts mid-run, the run is marked `STALE` after 2 minutes and can be retried.
- **HubSpot fields:** Only standard contact fields are synced; the lead message and local status stay in PostgreSQL.
- **Search scaling:** Uses case-insensitive `contains` queries (good for thousands of leads, not millions).
- **AI ratings are suggestions:** Sales reps always keep control of the lead status.

## AI Usage

See [docs/AI_USAGE.md](docs/AI_USAGE.md) for the step-by-step log of AI tools used during development.
