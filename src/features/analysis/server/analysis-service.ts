// AI analysis of leads. Each run is a row in lead_analyses:
// PENDING -> PROCESSING -> COMPLETED or FAILED. Runs happen in the background
// after the HTTP response is sent, and every run is kept as history.
import { after } from "next/server";
import type { AnalysisTrigger, Prisma } from "@/generated/prisma/client";
import { analyzeWithGemini } from "@/features/analysis/server/gemini";
import { syncLeadNow } from "@/features/integrations/server/integration-service";
import { buildAnalysisInput, hashAnalysisInput, PROMPT_VERSION } from "@/features/analysis/server/prompt";
import type { AnalysisDto } from "@/features/analysis/types";
import { getDb } from "@/lib/db";
import { isRecordNotFound } from "@/lib/db-errors";
import { getEnv } from "@/lib/env";
import { AppError } from "@/lib/errors";

// A run still "in progress" after this long died with the server process.
const STALE_AFTER_MS = 2 * 60 * 1000;

export const analysisSelect = {
  id: true,
  status: true,
  trigger: true,
  category: true,
  summary: true,
  reason: true,
  recommendedAction: true,
  errorCode: true,
  errorMessage: true,
  aiModel: true,
  promptVersion: true,
  inputTokens: true,
  outputTokens: true,
  latencyMs: true,
  createdAt: true,
  completedAt: true,
} satisfies Prisma.LeadAnalysisSelect;

type AnalysisRow = Prisma.LeadAnalysisGetPayload<{ select: typeof analysisSelect }>;

export function toAnalysisDto({ aiModel, ...row }: AnalysisRow): AnalysisDto {
  const stale = isStale(row);
  return {
    ...row,
    model: aiModel,
    // Show a stuck run as failed, so the UI stops waiting for it.
    status: stale ? "FAILED" : row.status,
    errorCode: stale ? "STALE" : row.errorCode,
    errorMessage: stale ? "The analysis didn't finish. Please try again." : row.errorMessage,
    createdAt: row.createdAt.toISOString(),
    completedAt: row.completedAt?.toISOString() ?? null,
  };
}

// Queue an analysis and run it once the response has been sent.
export async function scheduleAnalysis(leadId: string, trigger: AnalysisTrigger) {
  const analysisId = await queueAnalysis(leadId, trigger);
  if (analysisId) after(() => runAnalysis(analysisId));
}

// Creates a PENDING run. Returns null when there's nothing new to analyse.
export async function queueAnalysis(leadId: string, trigger: AnalysisTrigger): Promise<string | null> {
  const db = getDb();

  await db.leadAnalysis.updateMany({
    where: {
      leadId,
      status: { in: ["PENDING", "PROCESSING"] },
      createdAt: { lt: new Date(Date.now() - STALE_AFTER_MS) },
    },
    data: { status: "FAILED", errorCode: "STALE", errorMessage: "The analysis didn't finish.", completedAt: new Date() },
  });

  const lead = await db.lead.findUnique({
    where: { id: leadId },
    select: {
      email: true,
      phone: true,
      company: true,
      message: true,
      analyses: { orderBy: { createdAt: "desc" }, take: 1, select: { status: true, inputHash: true } },
    },
  });
  if (!lead) throw new AppError({ code: "NOT_FOUND", message: "Lead not found.", status: 404 });

  const inputHash = hashAnalysisInput(buildAnalysisInput(lead));
  const latest = lead.analyses[0];

  // Editing the name, phone number or status doesn't change what the AI sees.
  if (trigger === "LEAD_UPDATED" && latest?.inputHash === inputHash) return null;

  if (trigger === "MANUAL" && (latest?.status === "PENDING" || latest?.status === "PROCESSING")) {
    throw new AppError({
      code: "ANALYSIS_IN_PROGRESS",
      message: "This lead is already being analysed.",
      status: 409,
      retryable: true,
    });
  }

  const run = await db.leadAnalysis.create({
    data: {
      leadId,
      trigger,
      aiModel: getEnv().GEMINI_MODEL,
      promptVersion: PROMPT_VERSION,
      inputHash,
    },
    select: { id: true },
  });
  return run.id;
}

// Runs a queued analysis. It's called after the response is sent, so it
// never throws: AI failures are saved on the run, anything else is logged.
export async function runAnalysis(analysisId: string) {
  const db = getDb();
  try {
    // Only start runs that are still PENDING (not already started or marked stale).
    const claimed = await db.leadAnalysis.updateMany({
      where: { id: analysisId, status: "PENDING" },
      data: { status: "PROCESSING", startedAt: new Date() },
    });
    if (claimed.count === 0) return;

    const run = await db.leadAnalysis.findUniqueOrThrow({
      where: { id: analysisId },
      select: { leadId: true, createdAt: true, lead: { select: { email: true, phone: true, company: true, message: true } } },
    });

    const startedAt = Date.now();
    const outcome = await analyzeWithGemini(buildAnalysisInput(run.lead));
    const latencyMs = Date.now() - startedAt;

    if (!outcome.ok) {
      await db.leadAnalysis.update({
        where: { id: analysisId },
        data: { status: "FAILED", errorCode: outcome.errorCode, errorMessage: outcome.errorMessage, latencyMs, completedAt: new Date() },
      });
      return;
    }

    await db.$transaction([
      db.leadAnalysis.update({
        where: { id: analysisId },
        data: {
          status: "COMPLETED",
          ...outcome.result,
          inputTokens: outcome.inputTokens,
          outputTokens: outcome.outputTokens,
          latencyMs,
          completedAt: new Date(),
        },
      }),
      // Make this the lead's current result, unless a newer run already finished first.
      db.lead.updateMany({
        where: {
          id: run.leadId,
          OR: [{ currentAnalysisId: null }, { currentAnalysis: { createdAt: { lt: run.createdAt } } }],
        },
        data: { currentAnalysisId: analysisId },
      }),
    ]);
    if (outcome.result.category === "HOT") await syncLeadNow(run.leadId, "AUTO");
  } catch (err) {
    // The lead was deleted while it was being analysed: nothing left to update.
    if (isRecordNotFound(err)) return;

    // e.g. a database connection dropped. In production only the error type
    // and code are logged: messages can contain lead data.
    if (process.env.NODE_ENV === "production") {
      const code = (err as { code?: string }).code;
      console.error(`[analysis] run ${analysisId} failed: ${err instanceof Error ? err.name : err}${code ? ` (${code})` : ""}`);
    } else {
      console.error(`[analysis] run ${analysisId} failed:`, err);
    }

    // Mark it failed so the UI can offer a retry right away. If this write
    // fails too, the run still counts as stale after a couple of minutes.
    await db.leadAnalysis
      .updateMany({
        where: { id: analysisId, status: "PROCESSING" },
        data: {
          status: "FAILED",
          errorCode: "STALE",
          errorMessage: "The analysis didn't finish. Please try again.",
          completedAt: new Date(),
        },
      })
      .catch(() => {});
  }
}

export async function listAnalyses(leadId: string): Promise<AnalysisDto[]> {
  const lead = await getDb().lead.findUnique({
    where: { id: leadId },
    select: { analyses: { orderBy: { createdAt: "desc" }, take: 20, select: analysisSelect } },
  });
  if (!lead) throw new AppError({ code: "NOT_FOUND", message: "Lead not found.", status: 404 });
  return lead.analyses.map(toAnalysisDto);
}

function isStale(row: { status: string; createdAt: Date }) {
  const running = row.status === "PENDING" || row.status === "PROCESSING";
  return running && Date.now() - row.createdAt.getTime() > STALE_AFTER_MS;
}
