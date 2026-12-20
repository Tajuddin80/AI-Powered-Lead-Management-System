import { connection, type NextRequest } from "next/server";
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

export const PATCH = withErrorHandling(async (request: NextRequest, context: Context) => {
  const id = await getId(context);
  const patch = leadUpdateSchema.parse(await readJsonBody(request));
  return successResponse(await updateLead(id, patch));
});

// Analyses and sync history are removed with the lead (ON DELETE CASCADE).
export const DELETE = withErrorHandling(async (_request: NextRequest, context: Context) => {
  return successResponse(await deleteLead(await getId(context)));
});
