import { connection, type NextRequest } from "next/server";
import { leadCreateSchema, leadListQuerySchema } from "@/features/leads/schemas";
import { createLead, listLeads } from "@/features/leads/server/lead-service";
import { successResponse, withErrorHandling } from "@/lib/api-response";
import { readJsonBody } from "@/lib/http";

// GET /api/leads?status=NEW&q=acme&page=1&pageSize=20
export const GET = withErrorHandling(async (request: NextRequest) => {
  await connection(); // reads the database, so never prerender it
  const query = leadListQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams));
  return successResponse(await listLeads(query));
});

export const POST = withErrorHandling(async (request: NextRequest) => {
  const input = leadCreateSchema.parse(await readJsonBody(request));
  return successResponse(await createLead(input), 201);
});
