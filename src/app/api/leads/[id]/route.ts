import { connection, type NextRequest } from "next/server";
import { leadIdParamsSchema, leadUpdateSchema } from "@/features/leads/schemas";
import { deleteLead, getLead, updateLead } from "@/features/leads/server/lead-service";
import { successResponse, withErrorHandling } from "@/lib/api-response";
import { readJsonBody } from "@/lib/http";

type Context = RouteContext<"/api/leads/[id]">;

/** Validates the :id segment (400 if it isn't a UUID, before touching the database). */
async function leadIdFrom(context: Context): Promise<string> {
  return leadIdParamsSchema.parse(await context.params).id;
}

/** GET /api/leads/:id */
export const GET = withErrorHandling(async (_request: NextRequest, context: Context) => {
  await connection();
  return successResponse(await getLead(await leadIdFrom(context)));
});

/** PATCH /api/leads/:id: partial update, including status changes (pipeline rules apply). */
export const PATCH = withErrorHandling(async (request: NextRequest, context: Context) => {
  const id = await leadIdFrom(context);
  const patch = leadUpdateSchema.parse(await readJsonBody(request));
  return successResponse(await updateLead(id, patch));
});

/** DELETE /api/leads/:id: also removes the lead's analyses and integration history (cascade). */
export const DELETE = withErrorHandling(async (_request: NextRequest, context: Context) => {
  return successResponse(await deleteLead(await leadIdFrom(context)));
});
