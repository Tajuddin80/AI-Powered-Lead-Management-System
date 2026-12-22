import { connection, type NextRequest } from "next/server";
import { listAnalyses } from "@/features/analysis/server/analysis-service";
import { leadIdParamsSchema } from "@/features/leads/schemas";
import { successResponse, withErrorHandling } from "@/lib/api-response";

// GET /api/leads/:id/analyses - every AI run for the lead, newest first.
export const GET = withErrorHandling(async (_request: NextRequest, context: RouteContext<"/api/leads/[id]/analyses">) => {
  await connection();
  const { id } = leadIdParamsSchema.parse(await context.params);
  return successResponse(await listAnalyses(id));
});
