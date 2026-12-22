// AI analysis flow against the real database. Only the Gemini call is faked,
// so these tests are free, deterministic and don't depend on Google's uptime.
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as leadsRoute from "@/app/api/leads/route";
import * as leadRoute from "@/app/api/leads/[id]/route";
import * as analyzeRoute from "@/app/api/leads/[id]/analyze/route";
import * as analysesRoute from "@/app/api/leads/[id]/analyses/route";
import type { AnalysisOutcome } from "@/features/analysis/server/gemini";
import type { AnalysisDto } from "@/features/analysis/types";
import type { LeadDto, LeadListResult } from "@/features/leads/types";
import { getDb } from "@/lib/db";

const { backgroundTasks, analyzeWithGemini, syncLeadNow } = vi.hoisted(() => ({
  backgroundTasks: [] as (() => Promise<unknown>)[],
  analyzeWithGemini: vi.fn(),
  syncLeadNow: vi.fn(),
}));

// after() keeps the task so each test decides when background work runs.
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  connection: async () => {},
  after: (task: () => Promise<unknown>) => backgroundTasks.push(task),
}));
vi.mock("@/features/analysis/server/gemini", () => ({ analyzeWithGemini }));
vi.mock("@/features/integrations/server/integration-service", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/integrations/server/integration-service")>()),
  syncLeadNow,
}));

const BASE_URL = "http://localhost/api/leads";
const db = getDb();

beforeEach(() => {
  backgroundTasks.length = 0;
  analyzeWithGemini.mockReset();
  syncLeadNow.mockReset();
  syncLeadNow.mockResolvedValue(undefined);
});

afterEach(() => {
  backgroundTasks.length = 0;
});

afterAll(async () => {
  await db.lead.deleteMany({ where: { email: { contains: "@test.local" } } });
  await db.$disconnect();
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function aiResult(category: "HOT" | "WARM" | "COLD"): AnalysisOutcome {
  return {
    ok: true,
    result: {
      category,
      summary: `A ${category.toLowerCase()} lead.`,
      reason: "Test reason.",
      recommendedAction: "Test next step.",
    },
    inputTokens: 200,
    outputTokens: 60,
  };
}

async function runBackgroundTasks() {
  for (const task of backgroundTasks.splice(0)) await task();
}

function request(method: string, url: string, body?: unknown) {
  return new NextRequest(url, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const params = (id: string) => ({ params: Promise.resolve({ id }) });

async function read<T>(response: Promise<Response>) {
  const res = await response;
  return { status: res.status, body: (await res.json()) as { data: T; error: { code: string } } };
}

async function createLead(fields: Record<string, unknown> = {}) {
  const res = await read<LeadDto>(
    leadsRoute.POST(
      request("POST", BASE_URL, {
        firstName: "Jane",
        email: `${randomUUID()}@test.local`,
        phone: "+1 555 010 0199",
        company: "Acme Inc",
        message: "We want a demo for 20 reps this quarter.",
        ...fields,
      }),
    ),
  );
  expect(res.status).toBe(201);
  return res.body.data;
}

const getLead = async (id: string) =>
  (await read<LeadDto>(leadRoute.GET(request("GET", `${BASE_URL}/${id}`), params(id)))).body.data;
const patchLead = (id: string, body: unknown) => read<LeadDto>(leadRoute.PATCH(request("PATCH", `${BASE_URL}/${id}`, body), params(id)));
const analyze = (id: string) => read<LeadDto>(analyzeRoute.POST(request("POST", `${BASE_URL}/${id}/analyze`), params(id)));
const history = (id: string) => read<AnalysisDto[]>(analysesRoute.GET(request("GET", `${BASE_URL}/${id}/analyses`), params(id)));

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("AI analysis", () => {
  it("analyses a new lead in the background and stores the result", async () => {
    analyzeWithGemini.mockResolvedValueOnce(aiResult("HOT"));

    const created = await createLead();
    expect(created.latestAnalysis).toMatchObject({ status: "PENDING", trigger: "LEAD_CREATED" });
    expect(created.analysis).toBeNull();

    await runBackgroundTasks();

    const lead = await getLead(created.id);
    expect(lead.analysis).toMatchObject({
      status: "COMPLETED",
      category: "HOT",
      summary: "A hot lead.",
      recommendedAction: "Test next step.",
      inputTokens: 200,
      outputTokens: 60,
      promptVersion: "v1",
    });
    expect(lead.latestAnalysis?.id).toBe(lead.analysis?.id);
    expect((await db.lead.findUniqueOrThrow({ where: { id: lead.id } })).currentAnalysisId).toBe(lead.analysis?.id);
    expect(syncLeadNow).toHaveBeenCalledWith(lead.id, "AUTO");
  });

  it("does not trigger auto-sync when the lead is not HOT", async () => {
    analyzeWithGemini.mockResolvedValueOnce(aiResult("WARM"));

    await createLead();
    await runBackgroundTasks();

    expect(syncLeadNow).not.toHaveBeenCalled();
  });

  it("sends Gemini only the company, email domain, whether there's a phone, and the message", async () => {
    analyzeWithGemini.mockResolvedValueOnce(aiResult("WARM"));

    await createLead({ email: `jane-${randomUUID()}@test.local` });
    await runBackgroundTasks();

    expect(analyzeWithGemini).toHaveBeenCalledWith({
      company: "Acme Inc",
      emailDomain: "test.local",
      phoneProvided: true,
      message: "We want a demo for 20 reps this quarter.",
    });
  });

  it("records a failed run but keeps the last good result", async () => {
    analyzeWithGemini
      .mockResolvedValueOnce(aiResult("HOT"))
      .mockResolvedValueOnce({ ok: false, errorCode: "RATE_LIMITED", errorMessage: "Gemini's rate limit was reached." });

    const created = await createLead();
    await runBackgroundTasks();
    expect((await analyze(created.id)).status).toBe(202);
    await runBackgroundTasks();

    const lead = await getLead(created.id);
    expect(lead.latestAnalysis).toMatchObject({ status: "FAILED", errorCode: "RATE_LIMITED", trigger: "MANUAL" });
    expect(lead.analysis).toMatchObject({ status: "COMPLETED", category: "HOT" });
  });

  it("marks the run failed straight away if something unexpected breaks mid-run", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("NODE_ENV", "production");
    analyzeWithGemini.mockRejectedValueOnce(new Error("connection lost"));

    const created = await createLead();
    await runBackgroundTasks(); // must not throw, it runs after the response

    expect((await getLead(created.id)).latestAnalysis).toMatchObject({ status: "FAILED", errorCode: "STALE" });
    // Production logs only get the error type, never the message.
    expect(log.mock.calls.flat().join(" ")).toContain("failed: Error");
    expect(log.mock.calls.flat().join(" ")).not.toContain("connection lost");
    vi.unstubAllEnvs();
    log.mockRestore();
  });

  it("re-analyses after an edit only if something the AI reads changed", async () => {
    analyzeWithGemini.mockResolvedValue(aiResult("WARM"));
    const created = await createLead();
    await runBackgroundTasks();

    await patchLead(created.id, { firstName: "Janet", status: "CONTACTED" });
    expect(backgroundTasks).toHaveLength(0);

    await patchLead(created.id, { message: "Actually we need it for 200 reps, budget approved." });
    expect(backgroundTasks).toHaveLength(1);
    await runBackgroundTasks();

    const runs = (await history(created.id)).body.data;
    expect(runs.map((run) => run.trigger)).toEqual(["LEAD_UPDATED", "LEAD_CREATED"]);
  });

  it("refuses a manual run while one is in progress, unless that run is stale", async () => {
    const created = await createLead(); // its run stays PENDING: background tasks aren't run

    const busy = await analyze(created.id);
    expect(busy.status).toBe(409);
    expect(busy.body.error.code).toBe("ANALYSIS_IN_PROGRESS");

    // Pretend the server died 3 minutes ago in the middle of that run.
    await db.leadAnalysis.updateMany({
      where: { leadId: created.id },
      data: { createdAt: new Date(Date.now() - 3 * 60 * 1000) },
    });
    expect((await analyze(created.id)).status).toBe(202);

    const runs = (await history(created.id)).body.data;
    expect(runs.map((run) => [run.status, run.errorCode])).toEqual([
      ["PENDING", null],
      ["FAILED", "STALE"],
    ]);
  });

  it("doesn't let an older run that finishes last replace a newer result", async () => {
    const created = await createLead(); // run A queued
    await patchLead(created.id, { message: "Changed: we now need 50 seats." }); // run B queued
    const [taskA, taskB] = backgroundTasks.splice(0);

    analyzeWithGemini.mockResolvedValueOnce(aiResult("WARM")); // B finishes first
    await taskB();
    analyzeWithGemini.mockResolvedValueOnce(aiResult("COLD")); // then the older A
    await taskA();

    const lead = await getLead(created.id);
    expect(lead.analysis).toMatchObject({ category: "WARM", trigger: "LEAD_UPDATED" });
    const { currentAnalysisId } = await db.lead.findUniqueOrThrow({ where: { id: created.id } });
    expect(currentAnalysisId).toBe(lead.analysis?.id);
  });

  it("filters the lead list by AI category", async () => {
    const token = `tok${randomUUID().slice(0, 8)}`;
    analyzeWithGemini.mockResolvedValueOnce(aiResult("HOT")).mockResolvedValueOnce(aiResult("COLD"));
    const hot = await createLead({ company: `Hot ${token}` });
    await createLead({ company: `Cold ${token}` });
    await runBackgroundTasks();

    const res = await read<LeadListResult>(leadsRoute.GET(request("GET", `${BASE_URL}?q=${token}&category=HOT`)));
    expect(res.body.data.items.map((lead) => lead.id)).toEqual([hot.id]);
  });

  it("returns 404 for the history of an unknown lead", async () => {
    expect((await history(randomUUID())).status).toBe(404);
  });
});
