// AI analysis shapes returned by the API. Safe to use in the browser.
import type { AnalysisErrorCode, AnalysisStatus, AnalysisTrigger, LeadCategory } from "@/generated/prisma/enums";

export type { AnalysisStatus, LeadCategory };

export interface AnalysisDto {
  id: string;
  status: AnalysisStatus;
  trigger: AnalysisTrigger;
  category: LeadCategory | null;
  summary: string | null;
  reason: string | null;
  recommendedAction: string | null;
  errorCode: AnalysisErrorCode | null;
  errorMessage: string | null;
  model: string;
  promptVersion: string;
  inputTokens: number | null;
  outputTokens: number | null;
  latencyMs: number | null;
  createdAt: string;
  completedAt: string | null;
}

export const LEAD_CATEGORIES: LeadCategory[] = ["HOT", "WARM", "COLD"];

export const LEAD_CATEGORY_LABELS: Record<LeadCategory, string> = {
  HOT: "Hot",
  WARM: "Warm",
  COLD: "Cold",
};

export function isAnalysisRunning(analysis: AnalysisDto | null) {
  return analysis?.status === "PENDING" || analysis?.status === "PROCESSING";
}
