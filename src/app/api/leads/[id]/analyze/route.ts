import type { NextRequest } from "next/server";
import { scheduleAnalysis } from "@/features/analysis/server/analysis-service";
import { leadIdParamsSchema } from "@/features/leads/schemas";
import { getLead } from "@/features/leads/server/lead-service";
import { successResponse, withErrorHandling } from "@/lib/api-response";

// POST /api/leads/:id/analyze - run the AI analysis again (e.g. after a failure).
// 202: the run is queued; poll GET /api/leads/:id to see the result.
export const POST = withErrorHandling(async (_request: NextRequest, context: RouteContext<"/api/leads/[id]/analyze">) => {
  const { id } = leadIdParamsSchema.parse(await context.params);
  await scheduleAnalysis(id, "MANUAL");
  return successResponse(await getLead(id), 202);
});
