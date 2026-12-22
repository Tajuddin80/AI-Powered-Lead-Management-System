import { createHash } from "node:crypto";
import { after } from "next/server";
import type { Prisma, SyncTrigger } from "@/generated/prisma/client";
import { syncHubSpotContact, HubSpotError } from "@/features/integrations/server/hubspot";
import type { IntegrationDto } from "@/features/integrations/types";
import { getDb } from "@/lib/db";
import { AppError } from "@/lib/errors";

const STALE_AFTER_MS = 2 * 60 * 1000;

export const integrationSelect = {
  id: true,
  provider: true,
  externalId: true,
  status: true,
  lastSyncedAt: true,
  lastErrorCode: true,
  lastErrorMessage: true,
  updatedAt: true,
} satisfies Prisma.LeadIntegrationSelect;

type IntegrationRow = Prisma.LeadIntegrationGetPayload<{ select: typeof integrationSelect }>;

export function toIntegrationDto(row: IntegrationRow): IntegrationDto {
  return {
    ...row,
    lastSyncedAt: row.lastSyncedAt?.toISOString() ?? null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function scheduleSync(leadId: string, trigger: SyncTrigger) {
  const integrationId = await queueSync(leadId, trigger);
  if (integrationId) after(() => runSync(integrationId, trigger));
}

// Used by automatic rules when the response has already been sent.
export async function syncLeadNow(leadId: string, trigger: SyncTrigger) {
  const integrationId = await queueSync(leadId, trigger);
  if (integrationId) await runSync(integrationId, trigger);
}

async function queueSync(leadId: string, trigger: SyncTrigger): Promise<string | null> {
  const db = getDb();
  const now = new Date();
  await db.leadIntegration.updateMany({
    where: { leadId, provider: "HUBSPOT", status: { in: ["PENDING", "IN_PROGRESS"] }, updatedAt: { lt: new Date(now.getTime() - STALE_AFTER_MS) } },
    data: { status: "FAILED", lastErrorCode: "STALE", lastErrorMessage: "The sync did not finish. Please try again." },
  });

  const lead = await db.lead.findUnique({
    where: { id: leadId },
    select: { email: true, integrations: { where: { provider: "HUBSPOT" }, take: 1, select: { id: true, status: true, lastSyncedHash: true } } },
  });
  if (!lead) throw new AppError({ code: "NOT_FOUND", message: "Lead not found.", status: 404 });

  const current = lead.integrations[0];
  if (current?.status === "PENDING" || current?.status === "IN_PROGRESS") {
    if (trigger === "MANUAL") {
      throw new AppError({ code: "SYNC_IN_PROGRESS", message: "This lead is already syncing to HubSpot.", status: 409, retryable: true });
    }
    return null;
  }

  const integration = await db.leadIntegration.upsert({
    where: { leadId_provider: { leadId, provider: "HUBSPOT" } },
    create: { leadId, provider: "HUBSPOT", status: "PENDING" },
    update: { status: "PENDING", lastErrorCode: null, lastErrorMessage: null },
    select: { id: true },
  });
  return integration.id;
}

export async function runSync(integrationId: string, trigger: SyncTrigger) {
  const db = getDb();
  const claimed = await db.leadIntegration.updateMany({ where: { id: integrationId, status: "PENDING" }, data: { status: "IN_PROGRESS" } });
  if (claimed.count === 0) return;

  const integration = await db.leadIntegration.findUnique({
    where: { id: integrationId },
    select: {
      id: true,
      externalId: true,
      lastSyncedHash: true,
      lead: { select: { firstName: true, lastName: true, email: true, phone: true, company: true } },
    },
  });
  if (!integration) return;

  const payload = { firstName: integration.lead.firstName, lastName: integration.lead.lastName, email: integration.lead.email, phone: integration.lead.phone, company: integration.lead.company };
  const inputHash = hashPayload(payload);
  const startedAt = Date.now();
  let operation: "CREATED" | "UPDATED" | "NO_CHANGE" = "NO_CHANGE";
  let externalId = integration.externalId;
  let httpStatus: number | null = null;

  try {
    if (integration.lastSyncedHash !== inputHash || !externalId) {
      const result = await syncHubSpotContact(payload, externalId);
      externalId = result.externalId;
      operation = result.operation;
      httpStatus = result.httpStatus;
    }

    await finishSuccess(integrationId, externalId, inputHash, operation, httpStatus, Date.now() - startedAt, trigger);
  } catch (err) {
    if (err instanceof HubSpotError) httpStatus = err.httpStatus ?? null;
    const failure = toSyncFailure(err);
    await finishFailure(integrationId, failure, httpStatus, Date.now() - startedAt, trigger);
  }
}

async function finishSuccess(
  integrationId: string,
  externalId: string | null,
  inputHash: string,
  operation: "CREATED" | "UPDATED" | "NO_CHANGE",
  httpStatus: number | null,
  durationMs: number,
  trigger: SyncTrigger,
) {
  const db = getDb();
  await db.$transaction(async (tx) => {
    const integration = await tx.leadIntegration.update({
      where: { id: integrationId },
      data: { status: "SUCCEEDED", externalId, lastSyncedHash: inputHash, lastSyncedAt: new Date(), lastErrorCode: null, lastErrorMessage: null },
    });
    await tx.integrationEvent.create({
      data: { integrationId, attemptNumber: await nextAttemptNumber(tx, integrationId), trigger, operation, outcome: "SUCCEEDED", httpStatus, durationMs },
    });
    return integration;
  });
}

async function finishFailure(integrationId: string, failure: SyncFailure, httpStatus: number | null, durationMs: number, trigger: SyncTrigger) {
  const db = getDb();
  await db.$transaction(async (tx) => {
    await tx.leadIntegration.update({ where: { id: integrationId }, data: { status: "FAILED", lastErrorCode: failure.code, lastErrorMessage: failure.message } });
    await tx.integrationEvent.create({
      data: { integrationId, attemptNumber: await nextAttemptNumber(tx, integrationId), trigger, operation: null, outcome: "FAILED", httpStatus, errorCode: failure.code, errorMessage: failure.message, retryable: failure.retryable, durationMs },
    });
  });
}

async function nextAttemptNumber(tx: Prisma.TransactionClient, integrationId: string) {
  const latest = await tx.integrationEvent.findFirst({ where: { integrationId }, orderBy: { attemptNumber: "desc" }, select: { attemptNumber: true } });
  return (latest?.attemptNumber ?? 0) + 1;
}

interface SyncFailure {
  code: string;
  message: string;
  retryable: boolean;
}

function toSyncFailure(err: unknown): SyncFailure {
  if (err instanceof HubSpotError) return { code: err.code, message: err.message, retryable: err.retryable };
  return { code: "PROVIDER_ERROR", message: "HubSpot sync failed unexpectedly.", retryable: true };
}

function hashPayload(payload: unknown) {
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}
