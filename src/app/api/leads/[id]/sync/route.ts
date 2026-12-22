import { connection, type NextRequest } from "next/server";
import { scheduleSync } from "@/features/integrations/server/integration-service";
import { leadIdParamsSchema } from "@/features/leads/schemas";
import { getLead } from "@/features/leads/server/lead-service";
import { successResponse, withErrorHandling } from "@/lib/api-response";

type Context = RouteContext<"/api/leads/[id]/sync">;

export const POST = withErrorHandling(async (_request: NextRequest, context: Context) => {
  await connection();
  const id = leadIdParamsSchema.parse(await context.params).id;
  await scheduleSync(id, "MANUAL");
  return successResponse(await getLead(id), 202);
});
