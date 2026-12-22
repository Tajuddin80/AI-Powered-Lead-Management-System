import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Documentation",
  description: "Complete setup guide, architecture, API reference, AI analysis, and HubSpot integration documentation.",
  robots: { index: false, follow: false },
};

const NAV_ITEMS = [
  { id: "overview", label: "Overview" },
  { id: "quickstart", label: "Quick Start" },
  { id: "env", label: "Env Vars" },
  { id: "screenshots", label: "Screenshots" },
  { id: "architecture", label: "Architecture" },
  { id: "pipeline", label: "Status Pipeline" },
  { id: "ai", label: "Gemini AI" },
  { id: "hubspot", label: "HubSpot Sync" },
  { id: "api", label: "API Reference" },
  { id: "database", label: "Database" },
  { id: "scripts", label: "Scripts & Tests" },
  { id: "limitations", label: "Limitations" },
] as const;

const SCREENSHOTS = [
  {
    src: "/docs/screenshots/dashboard-dark.png",
    title: "Dashboard (Dark Theme)",
    caption: "Default dark mode with status filter tabs, live counts, AI rating filter, search, and pagination.",
  },
  {
    src: "/docs/screenshots/dashboard-light.png",
    title: "Dashboard (Light Theme)",
    caption: "Full light theme using CSS variables with WCAG AA text contrast and no flash on page load.",
  },
  {
    src: "/docs/screenshots/lead-detail.png",
    title: "Lead Detail & AI Analysis",
    caption: "AI rating, summary, reasoning, recommended next step, pipeline controls, and contact metadata.",
  },
  {
    src: "/docs/screenshots/lead-form-errors.png",
    title: "Validation & API Errors",
    caption: "Shared Zod validation plus server errors (like duplicate email) mapped directly to the matching field.",
  },
  {
    src: "/docs/screenshots/mobile-dark.png",
    title: "Mobile Responsive View",
    caption: "Compact table layout showing name, AI rating, and status with zero horizontal scrolling.",
    narrow: true,
  },
] as const;

const STACK = [
  ["Next.js 16", "App Router + Route Handlers (UI and API in one app)"],
  ["TypeScript", "Strict mode with shared client/server types"],
  ["PostgreSQL", "Hosted Prisma Postgres (or local Docker Postgres 16)"],
  ["Prisma 7", "Type-safe ORM with @prisma/adapter-pg driver adapter"],
  ["Zod 4", "Runtime validation shared by forms, API, and Gemini JSON"],
  ["Google Gemini", "Structured JSON lead scoring (default gemini-3.5-flash-lite)"],
  ["HubSpot CRM", "Server-side Contacts API upsert, retries, and audit trail"],
  ["SWR + Tailwind 4", "Data fetching, polling, and CSS-token dark/light theming"],
  ["Vitest 5", "Fast unit tests and PostgreSQL integration tests"],
] as const;

const ENV_VARS = [
  ["DATABASE_URL", "Yes", "PostgreSQL connection string (postgres:// or postgresql://). Works with hosted Prisma Postgres or local docker-compose.yml."],
  ["GEMINI_API_KEY", "For AI", "Google Gemini API key. If omitted, the app still works and analyses are saved as FAILED with CONFIG_ERROR."],
  ["GEMINI_MODEL", "No", "Any Gemini 3.x text model. Defaults to gemini-3.5-flash-lite."],
  ["HUBSPOT_ACCESS_TOKEN", "For HubSpot", "HubSpot private app token or service key with contacts read/write scopes. If omitted, syncs fail with CONFIG_ERROR."],
  ["NODE_ENV", "No", "development | test | production. Managed automatically by Next.js and Vitest."],
] as const;

const ENDPOINTS = [
  ["GET", "/api/health", "Checks database connectivity", "200", "503"],
  ["GET", "/api/leads", "Lists leads (status, category, q, page, pageSize)", "200", "400"],
  ["POST", "/api/leads", "Creates lead as NEW and queues AI analysis", "201", "400, 409, 413"],
  ["GET", "/api/leads/:id", "Gets lead with analysis, latestAnalysis, and integration", "200", "400, 404"],
  ["PATCH", "/api/leads/:id", "Updates fields or status; re-analyzes if AI input changed", "200", "400, 404, 409, 413"],
  ["DELETE", "/api/leads/:id", "Deletes lead and cascades history/sync records", "200", "400, 404"],
  ["POST", "/api/leads/:id/analyze", "Manually queues a new Gemini analysis run", "202", "400, 404, 409"],
  ["GET", "/api/leads/:id/analyses", "Lists up to 20 analysis runs, newest first", "200", "400, 404"],
  ["POST", "/api/leads/:id/sync", "Manually queues a HubSpot contact sync", "202", "400, 404, 409"],
] as const;

const ERROR_CODES = [
  ["VALIDATION_ERROR", "400", "Invalid body, query, or ID. details lists { field, message } per issue."],
  ["INVALID_JSON", "400", "Request body is not valid JSON."],
  ["PAYLOAD_TOO_LARGE", "413", "Request body exceeds 64 KB."],
  ["NOT_FOUND", "404", "No lead found with that ID."],
  ["EMAIL_ALREADY_EXISTS", "409", "Duplicate email (checked after trimming and lower-casing)."],
  ["INVALID_STATUS_TRANSITION", "409", "Status move violates pipeline rules. details.allowed lists valid moves."],
  ["LEAD_MODIFIED", "409", "Lead changed or was deleted concurrently (retryable)."],
  ["ANALYSIS_IN_PROGRESS", "409", "An AI analysis run is already pending or running (retryable)."],
  ["SYNC_IN_PROGRESS", "409", "A HubSpot sync is already pending or running (retryable)."],
  ["DATABASE_UNAVAILABLE", "503", "Database unreachable or timed out (retryable)."],
  ["INTERNAL_ERROR", "500", "Unexpected error. Technical details stay in server logs only."],
] as const;

const AI_ERRORS = [
  ["TIMEOUT", "No response within 20 seconds."],
  ["RATE_LIMITED", "HTTP 429 persisted after 3 SDK retry attempts."],
  ["PROVIDER_ERROR", "5xx response or network error after retries."],
  ["CONFIG_ERROR", "Missing/invalid GEMINI_API_KEY or unknown GEMINI_MODEL."],
  ["REFUSED", "Blocked by safety filters or stopped unexpectedly."],
  ["TRUNCATED", "Response cut off at maxOutputTokens before valid JSON completed."],
  ["SCHEMA_INVALID", "Returned invalid JSON or failed Zod schema validation."],
  ["STALE", "Run stopped mid-flight (for example, server restart) and timed out after 2 minutes."],
] as const;

const SCRIPTS = [
  ["npm run dev", "Start the Next.js development server on http://localhost:3000."],
  ["npm run build", "Generate Prisma client and build the production bundle."],
  ["npm start", "Serve the production build."],
  ["npm run lint", "Run ESLint across the repository."],
  ["npm run typecheck", "Generate Next.js route types and run tsc --noEmit."],
  ["npm test", "Run all unit tests (no database required)."],
  ["npm run test:int", "Run database, API, AI, and HubSpot integration tests against DATABASE_URL."],
  ["npm run db:migrate", "Create and apply a Prisma migration in development."],
  ["npm run db:deploy", "Apply pending migrations to an existing/hosted database."],
  ["npm run seed:demo", "Create 8 fictional demo leads via the running API (safe to re-run)."],
] as const;

export default function DocsPage() {
  return (
    <div className="flex flex-col gap-10">
      <header className="rounded-xl border border-border bg-surface p-6 sm:p-8">
        <p className="text-xs font-semibold tracking-widest text-accent-text uppercase">
          Project Documentation
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
          AI Lead Management System<span className="text-accent-text">.</span>
        </h1>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted sm:text-base">
          End-to-end documentation for the sales lead management app built with Next.js, PostgreSQL,
          Prisma 7, Zod 4, Google Gemini AI analysis, and HubSpot CRM contact sync. This page is
          intentionally unlisted from the app navigation so readers can land here directly at{" "}
          <code className="rounded bg-surface-raised px-1.5 py-0.5 font-mono text-xs text-foreground">
            /docs
          </code>
          .
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          {["Next.js 16", "PostgreSQL", "Prisma 7", "Zod 4", "Gemini AI", "HubSpot CRM", "Vitest 5"].map(
            (badge) => (
              <span
                key={badge}
                className="rounded-full border border-border-strong bg-surface-raised px-3 py-1 text-xs font-medium text-foreground"
              >
                {badge}
              </span>
            ),
          )}
        </div>
      </header>

      <div className="grid gap-8 lg:grid-cols-[200px_1fr]">
        <aside className="lg:sticky lg:top-6 lg:self-start">
          <nav
            aria-label="Documentation sections"
            className="flex flex-wrap gap-1.5 rounded-lg border border-border bg-surface p-3 lg:flex-col lg:gap-0.5"
          >
            <p className="mb-1 hidden px-2 text-[11px] font-semibold tracking-wider text-muted uppercase lg:block">
              On this page
            </p>
            {NAV_ITEMS.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                className="rounded px-2 py-1 text-xs text-muted transition-colors hover:bg-surface-raised hover:text-accent-text"
              >
                {item.label}
              </a>
            ))}
          </nav>
        </aside>

        <div className="flex min-w-0 flex-col gap-12">
          <Section id="overview" title="1. Overview & Tech Stack">
            <p className="text-sm leading-relaxed text-muted">
              A sales team uses this app to capture inbound leads, move them through a strict status
              pipeline (<strong className="text-foreground">New → Contacted → Qualified → Closed</strong>),
              automatically analyze buying intent with <strong className="text-foreground">Google Gemini</strong>,
              and sync contacts to <strong className="text-foreground">HubSpot CRM</strong> (manually
              for any lead, or automatically whenever Gemini classifies a lead as{" "}
              <strong className="text-accent-text">HOT</strong>).
            </p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {STACK.map(([name, desc]) => (
                <div key={name} className="rounded-lg border border-border bg-surface p-4">
                  <h3 className="text-sm font-semibold text-foreground">{name}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-muted">{desc}</p>
                </div>
              ))}
            </div>
          </Section>

          <Section id="quickstart" title="2. Quick Start (5 Minutes)">
            <p className="text-sm text-muted">
              Requires <strong className="text-foreground">Node.js 22+</strong> (see{" "}
              <code className="font-mono text-xs text-foreground">.nvmrc</code>) and a PostgreSQL
              database. You can use a <strong className="text-foreground">hosted Prisma Postgres URL</strong>{" "}
              (no Docker needed) or local Docker PostgreSQL.
            </p>

            <div className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-lg border border-border bg-surface p-4">
                <p className="mb-2 text-xs font-semibold tracking-wide text-accent-text uppercase">
                  Option A · Hosted Database (Recommended)
                </p>
                <CodeBlock>{`cp .env.example .env
# Set DATABASE_URL to your hosted postgres:// URL
# Add GEMINI_API_KEY and HUBSPOT_ACCESS_TOKEN

npm install
npm run db:deploy
npm run dev`}</CodeBlock>
              </div>
              <div className="rounded-lg border border-border bg-surface p-4">
                <p className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">
                  Option B · Local Docker PostgreSQL
                </p>
                <CodeBlock>{`cp .env.example .env
docker compose up -d

npm install
npm run db:deploy
npm run dev`}</CodeBlock>
              </div>
            </div>

            <div className="rounded-lg border border-border bg-surface p-4">
              <p className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">
                Optional · Add 8 demo leads (in a second terminal)
              </p>
              <CodeBlock>{`npm run seed:demo`}</CodeBlock>
              <p className="mt-2 text-xs text-muted">
                Verify the server and database connection at{" "}
                <code className="font-mono text-foreground">http://localhost:3000/api/health</code>.
                Expected response:{" "}
                <code className="font-mono text-foreground">
                  {`{ "success": true, "data": { "status": "ok", "database": "up" } }`}
                </code>
              </p>
            </div>
            <p className="rounded-md border border-border-strong bg-surface-raised px-4 py-3 text-xs text-muted">
              <strong className="text-foreground">Why create .env before npm install?</strong> The{" "}
              <code className="font-mono text-foreground">postinstall</code> script runs{" "}
              <code className="font-mono text-foreground">prisma generate</code>, and Prisma 7&apos;s{" "}
              <code className="font-mono text-foreground">prisma.config.ts</code> requires{" "}
              <code className="font-mono text-foreground">DATABASE_URL</code> to be set when loading.
            </p>
          </Section>

          <Section id="env" title="3. Environment Variables">
            <p className="text-sm text-muted">
              Validated at runtime in{" "}
              <code className="font-mono text-xs text-foreground">src/lib/env.ts</code>. Errors
              name the invalid variable without ever printing secret values.{" "}
              <code className="font-mono text-xs text-foreground">.env</code> is git-ignored.
            </p>
            <DataTable
              headers={["Variable", "Required", "Purpose"]}
              rows={ENV_VARS.map(([name, req, desc]) => [
                <code key={name} className="font-mono text-xs text-accent-text">{name}</code>,
                req,
                desc,
              ])}
            />
          </Section>

          <Section id="screenshots" title="4. Application Screenshots">
            <div className="grid gap-6">
              {SCREENSHOTS.map((shot) => (
                <figure
                  key={shot.src}
                  className="overflow-hidden rounded-xl border border-border bg-surface"
                >
                  <div className={`bg-background p-3 sm:p-4 ${"narrow" in shot && shot.narrow ? "flex justify-center" : ""}`}>
                    {/* Static local docs asset; plain img avoids image-optimizer overhead. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={shot.src}
                      alt={shot.title}
                      className={`rounded-lg border border-border ${
                        "narrow" in shot && shot.narrow ? "max-h-[560px] w-auto" : "w-full h-auto"
                      }`}
                    />
                  </div>
                  <figcaption className="border-t border-border px-4 py-3">
                    <p className="text-sm font-medium text-foreground">{shot.title}</p>
                    <p className="mt-0.5 text-xs text-muted">{shot.caption}</p>
                  </figcaption>
                </figure>
              ))}
            </div>
          </Section>

          <Section id="architecture" title="5. Architecture & Request Flow">
            <p className="text-sm text-muted">
              One Next.js App Router application serves both the UI and the JSON REST API. The UI
              calls the exact same REST endpoints through SWR and{" "}
              <code className="font-mono text-xs text-foreground">api-client.ts</code>.
            </p>
            <CodeBlock>{`src/app/api/**/route.ts               Thin HTTP layer: parse input -> call service -> return envelope
  -> src/features/*/schemas.ts        Zod 4 validation & normalisation (shared with the UI)
  -> src/features/*/server/*.ts       Business rules: pipeline, uniqueness, concurrency, AI, HubSpot
  -> src/lib/db.ts (Prisma 7 + pg)    PostgreSQL with unique indexes & hand-written CHECK constraints
errors -> AppError -> withErrorHandling()  Consistent JSON error envelope for every endpoint`}</CodeBlock>
            <div className="grid gap-3 sm:grid-cols-2">
              <InfoCard title="Feature Folders">
                <p>
                  Code is grouped under <code className="font-mono text-foreground">leads/</code>,{" "}
                  <code className="font-mono text-foreground">analysis/</code>, and{" "}
                  <code className="font-mono text-foreground">integrations/</code>. Everything outside{" "}
                  <code className="font-mono text-foreground">server/</code> is client-safe so schemas
                  and status rules stay in one place.
                </p>
              </InfoCard>
              <InfoCard title="Concurrency Safety">
                <p>
                  Updates check that the lead hasn&apos;t changed since it was read. Concurrent edits
                  return <code className="font-mono text-foreground">409 LEAD_MODIFIED</code> instead
                  of silently overwriting someone else&apos;s changes.
                </p>
              </InfoCard>
            </div>
          </Section>

          <Section id="pipeline" title="6. Lead Status Pipeline">
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface p-4 text-sm font-medium">
              <span className="rounded-md border border-accent bg-accent-soft px-3 py-1.5 text-accent-text">NEW</span>
              <span className="text-muted">→</span>
              <span className="rounded-md border border-border-strong bg-surface-raised px-3 py-1.5">CONTACTED</span>
              <span className="text-muted">→</span>
              <span className="rounded-md border border-border-strong bg-surface-raised px-3 py-1.5">QUALIFIED</span>
              <span className="text-muted">→</span>
              <span className="rounded-md border border-border-strong bg-surface-raised px-3 py-1.5">CLOSED</span>
            </div>
            <DataTable
              headers={["From", "Allowed Moves", "Rule"]}
              rows={[
                ["NEW", "CONTACTED, CLOSED", "Must contact before qualifying; can close directly."],
                ["CONTACTED", "QUALIFIED, CLOSED", "Normal forward progression or close out."],
                ["QUALIFIED", "CONTACTED, CLOSED", "Can move back if qualification falls through."],
                ["CLOSED", "CONTACTED", "Reopening always returns to CONTACTED."],
              ]}
            />
          </Section>

          <Section id="ai" title="7. AI Lead Analysis (Google Gemini)">
            <CodeBlock>{`POST /api/leads  ->  Save lead + queue PENDING analysis  ->  Return 201 immediately
                     Next.js after(): PENDING -> PROCESSING -> Gemini -> COMPLETED or FAILED
                     If category === "HOT": auto-syncs to HubSpot via syncLeadNow()
                     UI polls every 2 seconds while running`}</CodeBlock>
            <div className="grid gap-3 sm:grid-cols-2">
              <InfoCard title="Privacy & Data Minimization">
                <p>
                  Only <code className="font-mono text-foreground">company</code>, email{" "}
                  <code className="font-mono text-foreground">domain</code>,{" "}
                  <code className="font-mono text-foreground">phoneProvided</code> (boolean), and{" "}
                  <code className="font-mono text-foreground">message</code> are sent to Gemini.
                  Names, full emails, and phone numbers never leave the app.
                </p>
              </InfoCard>
              <InfoCard title="Prompt Injection & Fingerprinting">
                <p>
                  The lead message is passed as a JSON value separate from the system prompt. A
                  SHA-256 hash of the AI input ensures editing a lead&apos;s name or status never
                  wastes an AI call.
                </p>
              </InfoCard>
              <InfoCard title="Structured Output">
                <p>
                  One Zod schema in{" "}
                  <code className="font-mono text-foreground">gemini.ts</code> generates Gemini&apos;s
                  JSON Schema and validates the returned response before saving to PostgreSQL.
                </p>
              </InfoCard>
              <InfoCard title="History Protection">
                <p>
                  Every run is stored in{" "}
                  <code className="font-mono text-foreground">lead_analyses</code>. Failed retries
                  never overwrite{" "}
                  <code className="font-mono text-foreground">leads.current_analysis_id</code>, and
                  older late runs cannot replace newer results.
                </p>
              </InfoCard>
            </div>
            <CodeBlock>{`{
  "category": "HOT",
  "summary": "Northwind Logistics wants to replace spreadsheets for a 40-person sales team with approved Q1 budget and requested a demo next week.",
  "reason": "Clear buying intent, team size, approved budget, timeline, and explicit demo request.",
  "recommendedAction": "Schedule the requested demo for next week and send the calendar invite."
}`}</CodeBlock>
            <DataTable
              headers={["Failure Code", "When It Happens"]}
              rows={AI_ERRORS.map(([code, desc]) => [
                <code key={code} className="font-mono text-xs text-danger">{code}</code>,
                desc,
              ])}
            />
          </Section>

          <Section id="hubspot" title="8. HubSpot CRM Integration">
            <p className="text-sm leading-relaxed text-muted">
              Server-side integration with HubSpot Contacts API v3 using{" "}
              <code className="font-mono text-xs text-foreground">HUBSPOT_ACCESS_TOKEN</code>. The
              token is never exposed to the browser or written to the database.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <InfoCard title="Manual & Automatic Triggers">
                <p>
                  Click <strong className="text-foreground">Sync contact</strong> /{" "}
                  <strong className="text-foreground">Retry</strong> on any lead (
                  <code className="font-mono text-foreground">POST /api/leads/:id/sync</code>,
                  returns 202). Leads rated <strong className="text-accent-text">HOT</strong> by
                  Gemini trigger automatic sync directly inside the post-response worker.
                </p>
              </InfoCard>
              <InfoCard title="Upsert & No-Op Detection">
                <p>
                  Updates directly when an external ID is known; otherwise searches by email and
                  updates or creates. A SHA-256 payload hash skips calling HubSpot when contact
                  fields haven&apos;t changed (<code className="font-mono text-foreground">NO_CHANGE</code>).
                </p>
              </InfoCard>
              <InfoCard title="Fields Sent vs Kept Local">
                <p>
                  Sends standard HubSpot contact properties:{" "}
                  <code className="font-mono text-foreground">email</code>,{" "}
                  <code className="font-mono text-foreground">firstname</code>,{" "}
                  <code className="font-mono text-foreground">lastname</code>,{" "}
                  <code className="font-mono text-foreground">phone</code>, and{" "}
                  <code className="font-mono text-foreground">company</code>. Message and local
                  pipeline status stay in Postgres.
                </p>
              </InfoCard>
              <InfoCard title="Audit Trail & Safe Errors">
                <p>
                  Current state lives in{" "}
                  <code className="font-mono text-foreground">lead_integrations</code>; every attempt
                  is appended to{" "}
                  <code className="font-mono text-foreground">integration_events</code> with HTTP
                  status, duration, retryability, and a safe error code. Raw provider error text is
                  never stored.
                </p>
              </InfoCard>
            </div>
          </Section>

          <Section id="api" title="9. REST API Reference">
            <CodeBlock>{`// Success envelope
{ "success": true, "data": { ... } }

// Error envelope
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable explanation",
    "retryable": false,
    "details": [{ "field": "email", "message": "Enter a valid email address." }]
  }
}`}</CodeBlock>
            <DataTable
              headers={["Method", "Path", "Description", "OK", "Errors"]}
              rows={ENDPOINTS.map(([method, path, desc, ok, errs]) => [
                <code key={`${method}-${path}-m`} className="font-mono text-xs text-accent-text">{method}</code>,
                <code key={`${method}-${path}-p`} className="font-mono text-xs text-foreground">{path}</code>,
                desc,
                ok,
                errs,
              ])}
            />
            <DataTable
              headers={["Error Code", "HTTP", "Meaning"]}
              rows={ERROR_CODES.map(([code, status, desc]) => [
                <code key={code} className="font-mono text-xs text-foreground">{code}</code>,
                status,
                desc,
              ])}
            />
            <CodeBlock>{`# Create a lead
curl -X POST http://localhost:3000/api/leads \\
  -H 'content-type: application/json' \\
  -d '{"firstName":"Jane","lastName":"Doe","email":"jane@acme.com","company":"Acme","message":"We need a demo for 20 reps."}'

# Filter by status, AI category, and search text
curl 'http://localhost:3000/api/leads?status=NEW&category=HOT&q=acme&page=1&pageSize=20'

# Update status
curl -X PATCH http://localhost:3000/api/leads/<id> \\
  -H 'content-type: application/json' \\
  -d '{"status":"CONTACTED"}'

# Trigger HubSpot sync
curl -X POST http://localhost:3000/api/leads/<id>/sync`}</CodeBlock>
          </Section>

          <Section id="database" title="10. Database Schema & Integrity">
            <DataTable
              headers={["Table", "Relationship", "Purpose"]}
              rows={[
                [
                  <code key="leads" className="font-mono text-xs text-accent-text">leads</code>,
                  "Core entity",
                  "Contact details, message, pipeline status, and 1:1 current_analysis_id pointer.",
                ],
                [
                  <code key="lead_analyses" className="font-mono text-xs text-accent-text">lead_analyses</code>,
                  "N:1 to leads",
                  "Full history of every Gemini analysis run with model, prompt version, input hash, tokens, latency, and errors.",
                ],
                [
                  <code key="lead_integrations" className="font-mono text-xs text-accent-text">lead_integrations</code>,
                  "N:1 to leads",
                  "Latest sync state per provider (external ID, synced payload hash, status, last error).",
                ],
                [
                  <code key="integration_events" className="font-mono text-xs text-accent-text">integration_events</code>,
                  "N:1 to lead_integrations",
                  "Append-only audit log of every sync attempt with attempt number, operation, HTTP status, retryable flag, and duration.",
                ],
              ]}
            />
            <p className="text-sm text-muted">
              13 hand-written SQL <code className="font-mono text-xs text-foreground">CHECK</code>{" "}
              constraints in{" "}
              <code className="font-mono text-xs text-foreground">prisma/migrations/</code> back up
              application rules: trimmed lowercase emails, non-blank required strings, completed
              analyses must include results, failed runs/events must include error codes, hashes
              must be 64-char hex SHA-256 digests, and metrics/durations must be non-negative.
            </p>
          </Section>

          <Section id="scripts" title="11. Scripts & Testing">
            <DataTable
              headers={["Command", "What It Does"]}
              rows={SCRIPTS.map(([cmd, desc]) => [
                <code key={cmd} className="font-mono text-xs text-accent-text">{cmd}</code>,
                desc,
              ])}
            />
            <p className="text-xs text-muted">
              Integration tests create temporary <code className="font-mono text-foreground">@test.local</code>{" "}
              and <code className="font-mono text-foreground">@hubspot-test.local</code> rows and
              delete them automatically in <code className="font-mono text-foreground">afterAll</code>.
            </p>
          </Section>

          <Section id="limitations" title="12. Known Limitations & AI Usage">
            <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted">
              <li>
                <strong className="text-foreground">No authentication:</strong> Anyone who can reach
                the app can read and modify leads. Production deployments should add login and
                role-based access control.
              </li>
              <li>
                <strong className="text-foreground">In-process background work:</strong> Gemini
                analysis and HubSpot sync run via Next.js{" "}
                <code className="font-mono text-xs text-foreground">after()</code> instead of a
                dedicated queue. Stuck runs are flagged <code className="font-mono text-xs text-foreground">STALE</code>{" "}
                after 2 minutes and can be retried.
              </li>
              <li>
                <strong className="text-foreground">HubSpot field scope:</strong> Only standard
                contact fields are synced. Lead messages stay in Postgres to avoid assuming custom
                HubSpot properties exist.
              </li>
              <li>
                <strong className="text-foreground">Search scaling:</strong> Uses case-insensitive{" "}
                <code className="font-mono text-xs text-foreground">contains</code> queries, ideal
                for thousands of leads rather than millions.
              </li>
              <li>
                <strong className="text-foreground">AI accuracy:</strong> Ratings are decision
                support for sales reps, who remain in control of pipeline status.
              </li>
              <li>
                <strong className="text-foreground">AI development log:</strong> See{" "}
                <code className="font-mono text-xs text-foreground">docs/AI_USAGE.md</code> in the
                repository for the step-by-step record of AI tools used during development.
              </li>
            </ul>
          </Section>
        </div>
      </div>
    </div>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-8 flex flex-col gap-4 border-b border-border pb-10 last:border-b-0">
      <h2 className="text-xl font-semibold tracking-tight text-foreground">{title}</h2>
      {children}
    </section>
  );
}

function InfoCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-border bg-surface p-4 text-xs leading-relaxed text-muted">
      <h3 className="mb-1.5 text-sm font-semibold text-foreground">{title}</h3>
      {children}
    </div>
  );
}

function CodeBlock({ children }: { children: string }) {
  return (
    <pre className="overflow-x-auto rounded-lg border border-border bg-background p-4 font-mono text-xs leading-relaxed text-foreground">
      <code>{children}</code>
    </pre>
  );
}

function DataTable({ headers, rows }: { headers: readonly string[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-surface">
      <table className="w-full border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-border bg-surface-raised">
            {headers.map((header) => (
              <th key={header} className="px-3 py-2.5 font-semibold tracking-wide text-muted uppercase">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((cells, rowIndex) => (
            <tr key={rowIndex} className="border-b border-border last:border-b-0">
              {cells.map((cell, cellIndex) => (
                <td key={cellIndex} className="px-3 py-2.5 align-top leading-relaxed text-muted">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
