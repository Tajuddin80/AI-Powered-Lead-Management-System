/**
 * Database integration tests for the schema and its integrity rules.
 *
 * They run against the real database in DATABASE_URL (see `npm run test:int`),
 * so they prove what Postgres itself enforces: unique indexes, foreign keys,
 * cascades and the hand-written CHECK constraints in the init migration.
 *
 * Safe to run repeatedly against a shared database: every test lead uses a
 * unique `@test.local` email, and afterAll deletes them all. Child rows go with
 * them through ON DELETE CASCADE.
 */
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";

const db = getDb();

const TEST_EMAIL_DOMAIN = "@test.local";
/** Correctly shaped SHA-256 hex digest (64 lower-case hex chars). */
const SAMPLE_HASH = "0".repeat(64);

afterAll(async () => {
  // `contains` + insensitive also catches rows from a test whose deliberately
  // malformed email was unexpectedly accepted (upper-case, padded with spaces).
  await db.lead.deleteMany({
    where: { email: { contains: TEST_EMAIL_DOMAIN, mode: "insensitive" } },
  });
  // Close the connection pool so Vitest can exit.
  await db.$disconnect();
});

// ---------------------------------------------------------------------------
// Test data builders
// ---------------------------------------------------------------------------

function uniqueEmail(): string {
  return `${randomUUID()}${TEST_EMAIL_DOMAIN}`;
}

function createLead(data: Partial<Prisma.LeadUncheckedCreateInput> = {}) {
  return db.lead.create({
    data: {
      firstName: "Test",
      email: uniqueEmail(),
      message: "Interested in a demo for a 20-person sales team.",
      ...data,
    },
  });
}

function completedAnalysis(leadId: string): Prisma.LeadAnalysisUncheckedCreateInput {
  return {
    leadId,
    trigger: "LEAD_CREATED",
    status: "COMPLETED",
    category: "HOT",
    summary: "Sales team of 20 wants a demo this quarter.",
    reason: "Clear need, team size and timeline.",
    recommendedAction: "Call within 24 hours to book the demo.",
    aiModel: "test-model",
    promptVersion: "test-v1",
    inputHash: SAMPLE_HASH,
    completedAt: new Date(),
  };
}

function failedAnalysis(leadId: string): Prisma.LeadAnalysisUncheckedCreateInput {
  return {
    leadId,
    trigger: "MANUAL",
    status: "FAILED",
    errorCode: "TIMEOUT",
    errorMessage: "The AI provider did not respond in time.",
    aiModel: "test-model",
    promptVersion: "test-v1",
    inputHash: SAMPLE_HASH,
  };
}

function createIntegration(
  leadId: string,
  data: Partial<Prisma.LeadIntegrationUncheckedCreateInput> = {},
) {
  return db.leadIntegration.create({ data: { leadId, provider: "HUBSPOT", ...data } });
}

function createEvent(integrationId: string, attemptNumber: number) {
  return db.integrationEvent.create({
    data: {
      integrationId,
      attemptNumber,
      trigger: "MANUAL",
      operation: "CREATED",
      outcome: "SUCCEEDED",
      httpStatus: 201,
      durationMs: 150,
    },
  });
}

// ---------------------------------------------------------------------------
// Assertion helpers
// ---------------------------------------------------------------------------

/** Awaits a write that must fail and returns its error. */
async function captureRejection(write: Promise<unknown>): Promise<unknown> {
  try {
    await write;
  } catch (err) {
    return err;
  }
  throw new Error("Expected the database to reject this write, but it succeeded.");
}

/** Asserts a unique index rejected the write (Prisma error P2002). */
async function expectUniqueViolation(write: Promise<unknown>): Promise<void> {
  const err = await captureRejection(write);
  expect(err).toBeInstanceOf(Prisma.PrismaClientKnownRequestError);
  expect((err as Prisma.PrismaClientKnownRequestError).code).toBe("P2002");
}

/**
 * Asserts that the named CHECK constraint rejected the write. Matching on the
 * constraint name (not just "some error") proves the intended rule fired.
 */
async function expectCheckViolation(write: Promise<unknown>, constraint: string): Promise<void> {
  const err = await captureRejection(write);
  expect(describeError(err)).toContain(constraint);
}

function describeError(err: unknown): string {
  const parts: string[] = [];
  let current: unknown = err;
  while (current instanceof Error && parts.length < 5) {
    parts.push(current.message);
    if ("meta" in current) parts.push(JSON.stringify(current.meta));
    current = current.cause;
  }
  return parts.join("\n");
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("leads", () => {
  it("defaults a new lead to status NEW with no current analysis", async () => {
    const lead = await createLead();

    expect(lead.status).toBe("NEW");
    expect(lead.currentAnalysisId).toBeNull();
  });

  it("rejects a duplicate email", async () => {
    const lead = await createLead();

    await expectUniqueViolation(createLead({ email: lead.email }));
  });

  it("rejects an email that is not lower-cased and trimmed", async () => {
    await expectCheckViolation(
      createLead({ email: uniqueEmail().toUpperCase() }),
      "leads_email_normalized_chk",
    );
    await expectCheckViolation(
      createLead({ email: `  ${uniqueEmail()}  ` }),
      "leads_email_normalized_chk",
    );
  });
});

describe("lead analyses", () => {
  it("keeps every analysis and filters leads by the current analysis category", async () => {
    const lead = await createLead();
    const completed = await db.leadAnalysis.create({ data: completedAnalysis(lead.id) });
    await db.leadAnalysis.create({ data: failedAnalysis(lead.id) });
    await db.lead.update({
      where: { id: lead.id },
      data: { currentAnalysisId: completed.id },
    });

    const hotLeads = await db.lead.findMany({
      where: { currentAnalysis: { category: "HOT" } },
      select: { id: true },
    });
    expect(hotLeads.map((l) => l.id)).toContain(lead.id);

    const withHistory = await db.lead.findUniqueOrThrow({
      where: { id: lead.id },
      include: { analyses: true },
    });
    expect(withHistory.analyses).toHaveLength(2);
    expect(withHistory.analyses.map((a) => a.status).sort()).toEqual(["COMPLETED", "FAILED"]);
  });

  it("rejects a COMPLETED analysis that is missing any result field", async () => {
    const lead = await createLead();
    const requiredWhenCompleted = ["category", "summary", "recommendedAction", "completedAt"] as const;

    for (const field of requiredWhenCompleted) {
      await expectCheckViolation(
        db.leadAnalysis.create({ data: { ...completedAnalysis(lead.id), [field]: null } }),
        "lead_analyses_completed_has_result_chk",
      );
    }
  });

  it("rejects a FAILED analysis without an error code", async () => {
    const lead = await createLead();

    await expectCheckViolation(
      db.leadAnalysis.create({ data: { ...failedAnalysis(lead.id), errorCode: null } }),
      "lead_analyses_failed_has_error_chk",
    );
  });

  it("does not let two leads share the same current analysis", async () => {
    const leadA = await createLead();
    const leadB = await createLead();
    const analysis = await db.leadAnalysis.create({ data: completedAnalysis(leadA.id) });
    await db.lead.update({ where: { id: leadA.id }, data: { currentAnalysisId: analysis.id } });

    await expectUniqueViolation(
      db.lead.update({ where: { id: leadB.id }, data: { currentAnalysisId: analysis.id } }),
    );
  });

  it("clears the current-analysis pointer when that analysis is deleted", async () => {
    const lead = await createLead();
    const analysis = await db.leadAnalysis.create({ data: completedAnalysis(lead.id) });
    await db.lead.update({ where: { id: lead.id }, data: { currentAnalysisId: analysis.id } });

    await db.leadAnalysis.delete({ where: { id: analysis.id } });

    const after = await db.lead.findUnique({ where: { id: lead.id } });
    expect(after).not.toBeNull();
    expect(after?.currentAnalysisId).toBeNull();
  });
});

describe("lead integrations", () => {
  it("allows only one row per lead per provider", async () => {
    const lead = await createLead();
    await createIntegration(lead.id);

    await expectUniqueViolation(createIntegration(lead.id));
  });

  it("rejects SUCCEEDED without an external ID", async () => {
    const lead = await createLead();

    await expectCheckViolation(
      createIntegration(lead.id, { status: "SUCCEEDED", lastSyncedAt: new Date() }),
      "lead_integrations_succeeded_has_external_id_chk",
    );
  });

  it("allows many leads with no external ID yet", async () => {
    const [leadA, leadB] = await Promise.all([createLead(), createLead()]);

    const rows = await Promise.all([createIntegration(leadA.id), createIntegration(leadB.id)]);

    expect(rows.map((r) => r.externalId)).toEqual([null, null]);
  });

  it("does not let two leads share the same external record", async () => {
    const [leadA, leadB] = await Promise.all([createLead(), createLead()]);
    const externalId = `test-${randomUUID()}`;
    await createIntegration(leadA.id, { externalId });

    await expectUniqueViolation(createIntegration(leadB.id, { externalId }));
  });
});

describe("integration events", () => {
  it("stores numbered attempts and rejects duplicate or zero attempt numbers", async () => {
    const lead = await createLead();
    const integration = await createIntegration(lead.id);

    await createEvent(integration.id, 1);
    await createEvent(integration.id, 2);
    const stored = await db.integrationEvent.findMany({
      where: { integrationId: integration.id },
      orderBy: { attemptNumber: "asc" },
    });
    expect(stored.map((e) => e.attemptNumber)).toEqual([1, 2]);

    await expectUniqueViolation(createEvent(integration.id, 2));
    await expectCheckViolation(
      createEvent(integration.id, 0),
      "integration_events_attempt_number_positive_chk",
    );
  });
});

describe("deleting a lead", () => {
  it("removes its analyses, integrations and events, and leaves other leads untouched", async () => {
    const lead = await createLead();
    const current = await db.leadAnalysis.create({ data: completedAnalysis(lead.id) });
    await db.leadAnalysis.create({ data: failedAnalysis(lead.id) });
    await db.lead.update({ where: { id: lead.id }, data: { currentAnalysisId: current.id } });
    const integration = await createIntegration(lead.id);
    await createEvent(integration.id, 1);
    await createEvent(integration.id, 2);

    const otherLead = await createLead();
    const otherAnalysis = await db.leadAnalysis.create({ data: completedAnalysis(otherLead.id) });

    await db.lead.delete({ where: { id: lead.id } });

    const [analyses, integrations, events] = await Promise.all([
      db.leadAnalysis.count({ where: { leadId: lead.id } }),
      db.leadIntegration.count({ where: { leadId: lead.id } }),
      db.integrationEvent.count({ where: { integrationId: integration.id } }),
    ]);
    expect({ analyses, integrations, events }).toEqual({ analyses: 0, integrations: 0, events: 0 });

    expect(await db.lead.findUnique({ where: { id: otherLead.id } })).not.toBeNull();
    expect(await db.leadAnalysis.findUnique({ where: { id: otherAnalysis.id } })).not.toBeNull();
  });
});
