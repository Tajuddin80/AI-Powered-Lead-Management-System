-- CreateEnum
CREATE TYPE "LeadStatus" AS ENUM ('NEW', 'CONTACTED', 'QUALIFIED', 'CLOSED');

-- CreateEnum
CREATE TYPE "LeadCategory" AS ENUM ('HOT', 'WARM', 'COLD');

-- CreateEnum
CREATE TYPE "AnalysisStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "AnalysisTrigger" AS ENUM ('LEAD_CREATED', 'LEAD_UPDATED', 'MANUAL');

-- CreateEnum
CREATE TYPE "AnalysisErrorCode" AS ENUM ('TIMEOUT', 'RATE_LIMITED', 'REFUSED', 'TRUNCATED', 'SCHEMA_INVALID', 'PROVIDER_ERROR', 'CONFIG_ERROR', 'STALE');

-- CreateEnum
CREATE TYPE "IntegrationProvider" AS ENUM ('HUBSPOT');

-- CreateEnum
CREATE TYPE "SyncStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'SUCCEEDED', 'FAILED');

-- CreateEnum
CREATE TYPE "SyncTrigger" AS ENUM ('AUTO', 'MANUAL');

-- CreateEnum
CREATE TYPE "SyncOperation" AS ENUM ('CREATED', 'UPDATED', 'NO_CHANGE');

-- CreateEnum
CREATE TYPE "AttemptOutcome" AS ENUM ('SUCCEEDED', 'FAILED');

-- CreateTable
CREATE TABLE "leads" (
    "id" UUID NOT NULL,
    "first_name" VARCHAR(100) NOT NULL,
    "last_name" VARCHAR(100),
    "email" VARCHAR(254) NOT NULL,
    "phone" VARCHAR(30),
    "company" VARCHAR(200),
    "message" VARCHAR(5000) NOT NULL,
    "status" "LeadStatus" NOT NULL DEFAULT 'NEW',
    "current_analysis_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "leads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lead_analyses" (
    "id" UUID NOT NULL,
    "lead_id" UUID NOT NULL,
    "status" "AnalysisStatus" NOT NULL DEFAULT 'PENDING',
    "trigger" "AnalysisTrigger" NOT NULL,
    "category" "LeadCategory",
    "summary" VARCHAR(1000),
    "reason" VARCHAR(1000),
    "recommended_action" VARCHAR(500),
    "ai_model" VARCHAR(100) NOT NULL,
    "prompt_version" VARCHAR(20) NOT NULL,
    "input_hash" CHAR(64) NOT NULL,
    "error_code" "AnalysisErrorCode",
    "error_message" VARCHAR(500),
    "input_tokens" INTEGER,
    "output_tokens" INTEGER,
    "latency_ms" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "started_at" TIMESTAMPTZ(3),
    "completed_at" TIMESTAMPTZ(3),

    CONSTRAINT "lead_analyses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lead_integrations" (
    "id" UUID NOT NULL,
    "lead_id" UUID NOT NULL,
    "provider" "IntegrationProvider" NOT NULL,
    "external_id" VARCHAR(100),
    "status" "SyncStatus" NOT NULL DEFAULT 'PENDING',
    "last_synced_at" TIMESTAMPTZ(3),
    "last_synced_hash" CHAR(64),
    "last_error_code" VARCHAR(50),
    "last_error_message" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "lead_integrations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "integration_events" (
    "id" UUID NOT NULL,
    "integration_id" UUID NOT NULL,
    "attempt_number" INTEGER NOT NULL,
    "trigger" "SyncTrigger" NOT NULL,
    "operation" "SyncOperation",
    "outcome" "AttemptOutcome" NOT NULL,
    "http_status" SMALLINT,
    "error_code" VARCHAR(50),
    "error_message" VARCHAR(500),
    "retryable" BOOLEAN NOT NULL DEFAULT false,
    "duration_ms" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "integration_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "leads_email_key" ON "leads"("email");

-- CreateIndex
CREATE UNIQUE INDEX "leads_current_analysis_id_key" ON "leads"("current_analysis_id");

-- CreateIndex
CREATE INDEX "leads_status_created_at_idx" ON "leads"("status", "created_at" DESC);

-- CreateIndex
CREATE INDEX "leads_created_at_idx" ON "leads"("created_at" DESC);

-- CreateIndex
CREATE INDEX "lead_analyses_lead_id_created_at_idx" ON "lead_analyses"("lead_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "lead_analyses_status_created_at_idx" ON "lead_analyses"("status", "created_at");

-- CreateIndex
CREATE INDEX "lead_integrations_status_idx" ON "lead_integrations"("status");

-- CreateIndex
CREATE UNIQUE INDEX "lead_integrations_lead_id_provider_key" ON "lead_integrations"("lead_id", "provider");

-- CreateIndex
CREATE UNIQUE INDEX "lead_integrations_provider_external_id_key" ON "lead_integrations"("provider", "external_id");

-- CreateIndex
CREATE UNIQUE INDEX "integration_events_integration_id_attempt_number_key" ON "integration_events"("integration_id", "attempt_number");

-- AddForeignKey
ALTER TABLE "leads" ADD CONSTRAINT "leads_current_analysis_id_fkey" FOREIGN KEY ("current_analysis_id") REFERENCES "lead_analyses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_analyses" ADD CONSTRAINT "lead_analyses_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lead_integrations" ADD CONSTRAINT "lead_integrations_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "integration_events" ADD CONSTRAINT "integration_events_integration_id_fkey" FOREIGN KEY ("integration_id") REFERENCES "lead_integrations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- -----------------------------------------------------------------------------
-- Data-integrity rules Prisma cannot express in schema.prisma.
-- Appended to the init migration (created with `prisma migrate dev --create-only`).
-- Prisma does not manage CHECK constraints, so later migrations leave them untouched.
-- -----------------------------------------------------------------------------

-- leads
ALTER TABLE "leads"
  ADD CONSTRAINT "leads_email_normalized_chk"   CHECK ("email" = lower(btrim("email"))),
  ADD CONSTRAINT "leads_first_name_present_chk" CHECK (btrim("first_name") <> ''),
  ADD CONSTRAINT "leads_message_present_chk"    CHECK (btrim("message") <> '');

-- lead_analyses
ALTER TABLE "lead_analyses"
  ADD CONSTRAINT "lead_analyses_completed_has_result_chk" CHECK (
    "status" <> 'COMPLETED'
    OR ("category" IS NOT NULL AND "summary" IS NOT NULL
        AND "recommended_action" IS NOT NULL AND "completed_at" IS NOT NULL)
  ),
  ADD CONSTRAINT "lead_analyses_failed_has_error_chk" CHECK (
    "status" <> 'FAILED' OR "error_code" IS NOT NULL
  ),
  ADD CONSTRAINT "lead_analyses_input_hash_format_chk" CHECK ("input_hash" ~ '^[0-9a-f]{64}$'),
  ADD CONSTRAINT "lead_analyses_metrics_non_negative_chk" CHECK (
    ("input_tokens"  IS NULL OR "input_tokens"  >= 0) AND
    ("output_tokens" IS NULL OR "output_tokens" >= 0) AND
    ("latency_ms"    IS NULL OR "latency_ms"    >= 0)
  );

-- lead_integrations
ALTER TABLE "lead_integrations"
  ADD CONSTRAINT "lead_integrations_succeeded_has_external_id_chk" CHECK (
    "status" <> 'SUCCEEDED' OR ("external_id" IS NOT NULL AND "last_synced_at" IS NOT NULL)
  ),
  ADD CONSTRAINT "lead_integrations_synced_hash_format_chk" CHECK (
    "last_synced_hash" IS NULL OR "last_synced_hash" ~ '^[0-9a-f]{64}$'
  );

-- integration_events
ALTER TABLE "integration_events"
  ADD CONSTRAINT "integration_events_attempt_number_positive_chk" CHECK ("attempt_number" >= 1),
  ADD CONSTRAINT "integration_events_http_status_range_chk" CHECK (
    "http_status" IS NULL OR "http_status" BETWEEN 100 AND 599
  ),
  ADD CONSTRAINT "integration_events_duration_non_negative_chk" CHECK (
    "duration_ms" IS NULL OR "duration_ms" >= 0
  ),
  ADD CONSTRAINT "integration_events_failed_has_error_chk" CHECK (
    "outcome" <> 'FAILED' OR "error_code" IS NOT NULL
  );
