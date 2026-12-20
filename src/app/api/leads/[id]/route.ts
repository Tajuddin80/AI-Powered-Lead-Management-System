import { connection, type NextRequest } from "next/server";
import { scheduleAnalysis } from "@/features/analysis/server/analysis-service";
import { leadIdParamsSchema, leadUpdateSchema } from "@/features/leads/schemas";
import { deleteLead, getLead, updateLead } from "@/features/leads/server/lead-service";
import { successResponse, withErrorHandling } from "@/lib/api-response";
import { readJsonBody } from "@/lib/http";

type Context = RouteContext<"/api/leads/[id]">;

// 400 for a malformed id, before we query the database.
async function getId(context: Context) {
  return leadIdParamsSchema.parse(await context.params).id;
}

export const GET = withErrorHandling(async (_request: NextRequest, context: Context) => {
  await connection();
  return successResponse(await getLead(await getId(context)));
});

// Re-analyses the lead only if a field the AI reads (company, email domain,
// phone given or not, message) changed.
export const PATCH = withErrorHandling(async (request: NextRequest, context: Context) => {
  const id = await getId(context);
  const patch = leadUpdateSchema.parse(await readJsonBody(request));
  await updateLead(id, patch);
  await scheduleAnalysis(id, "LEAD_UPDATED");
  return successResponse(await getLead(id));
});

// Analyses and sync history are removed with the lead (ON DELETE CASCADE).
export const DELETE = withErrorHandling(async (_request: NextRequest, context: Context) => {
  return successResponse(await deleteLead(await getId(context)));
});
