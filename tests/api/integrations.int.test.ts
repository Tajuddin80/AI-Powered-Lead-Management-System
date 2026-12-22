import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as syncRoute from "@/app/api/leads/[id]/sync/route";
import type { HubSpotSyncResult } from "@/features/integrations/server/hubspot";
import type { LeadDto } from "@/features/leads/types";
import { getDb } from "@/lib/db";

const { backgroundTasks, syncHubSpotContact, MockHubSpotError } = vi.hoisted(() => {
  class MockHubSpotError extends Error {
    constructor(
      readonly code: string,
      message: string,
      readonly httpStatus?: number,
      readonly retryable = false,
    ) {
      super(message);
      this.name = "HubSpotError";
    }
  }
  return {
    backgroundTasks: [] as (() => Promise<unknown>)[],
    syncHubSpotContact: vi.fn<(...args: unknown[]) => Promise<HubSpotSyncResult>>(),
    MockHubSpotError,
  };
});

vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  connection: async () => {},
  after: (task: () => Promise<unknown>) => backgroundTasks.push(task),
}));
vi.mock("@/features/integrations/server/hubspot", () => ({ HubSpotError: MockHubSpotError, syncHubSpotContact }));

const db = getDb();
let externalId = "";

beforeEach(() => {
  backgroundTasks.length = 0;
  syncHubSpotContact.mockReset();
  externalId = `hs-${randomUUID()}`;
  syncHubSpotContact.mockResolvedValue({ externalId, operation: "CREATED", httpStatus: 201 });
});

afterEach(() => backgroundTasks.length = 0);
afterAll(async () => {
  await db.lead.deleteMany({ where: { email: { contains: "@hubspot-test.local" } } });
  await db.$disconnect();
});

describe("HubSpot sync", () => {
  it("queues a contact sync and records the successful attempt", async () => {
    const lead = await createLead();

    const response = await syncRoute.POST(request(lead.id), { params: Promise.resolve({ id: lead.id }) });
    expect(response.status).toBe(202);
    expect(backgroundTasks).toHaveLength(1);
    await backgroundTasks[0]();

    const stored = await db.lead.findUniqueOrThrow({ where: { id: lead.id }, include: { integrations: { include: { events: true } } } });
    expect(stored.integrations[0]).toMatchObject({ status: "SUCCEEDED", externalId });
    expect(stored.integrations[0].events).toMatchObject([{ operation: "CREATED", outcome: "SUCCEEDED", trigger: "MANUAL", httpStatus: 201 }]);
  });

  it("skips the provider on an unchanged retry and records NO_CHANGE", async () => {
    const lead = await createLead();
    await syncRoute.POST(request(lead.id), { params: Promise.resolve({ id: lead.id }) });
    await backgroundTasks.shift()?.();
    const afterFirst = await db.leadIntegration.findUniqueOrThrow({ where: { leadId_provider: { leadId: lead.id, provider: "HUBSPOT" } } });
    expect(afterFirst).toMatchObject({ status: "SUCCEEDED", externalId });
    syncHubSpotContact.mockClear();
    await syncRoute.POST(request(lead.id), { params: Promise.resolve({ id: lead.id }) });
    await backgroundTasks.shift()?.();

    expect(syncHubSpotContact).not.toHaveBeenCalled();
    const integration = await db.leadIntegration.findUniqueOrThrow({ where: { leadId_provider: { leadId: lead.id, provider: "HUBSPOT" } }, include: { events: { orderBy: { attemptNumber: "asc" } } } });
    expect(integration.events.map((event) => event.operation)).toEqual(["CREATED", "NO_CHANGE"]);
  });

  it("records a failed attempt with retry metadata and keeps error details safe", async () => {
    const lead = await createLead();
    syncHubSpotContact.mockRejectedValueOnce(new MockHubSpotError("RATE_LIMITED", "HubSpot rate limit reached. Try again later.", 429, true));

    const response = await syncRoute.POST(request(lead.id), { params: Promise.resolve({ id: lead.id }) });
    expect(response.status).toBe(202);
    await backgroundTasks.shift()?.();

    const integration = await db.leadIntegration.findUniqueOrThrow({
      where: { leadId_provider: { leadId: lead.id, provider: "HUBSPOT" } },
      include: { events: true },
    });
    expect(integration).toMatchObject({
      status: "FAILED",
      externalId: null,
      lastErrorCode: "RATE_LIMITED",
      lastErrorMessage: "HubSpot rate limit reached. Try again later.",
    });
    expect(integration.events).toMatchObject([
      { outcome: "FAILED", operation: null, httpStatus: 429, errorCode: "RATE_LIMITED", retryable: true },
    ]);
  });
});

async function createLead(): Promise<LeadDto> {
  const lead = await db.lead.create({
    data: { firstName: "HubSpot", email: `${randomUUID()}@hubspot-test.local`, company: "Acme", message: "Demo" },
  });
  return { ...lead, lastName: lead.lastName, phone: lead.phone, status: lead.status, createdAt: lead.createdAt.toISOString(), updatedAt: lead.updatedAt.toISOString(), analysis: null, latestAnalysis: null, integration: null };
}

function request(id: string) {
  return new NextRequest(`http://localhost/api/leads/${id}/sync`, { method: "POST" });
}
