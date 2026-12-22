import { connection, type NextRequest } from "next/server";
import { scheduleAnalysis } from "@/features/analysis/server/analysis-service";
import { leadCreateSchema, leadListQuerySchema } from "@/features/leads/schemas";
import { createLead, getLead, listLeads } from "@/features/leads/server/lead-service";
import { successResponse, withErrorHandling } from "@/lib/api-response";
import { readJsonBody } from "@/lib/http";

// GET /api/leads?status=NEW&category=HOT&q=acme&page=1&pageSize=20
export const GET = withErrorHandling(async (request: NextRequest) => {
  await connection(); // reads the database, so never prerender it
  const query = leadListQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams));
  return successResponse(await listLeads(query));
});

// Creates the lead and analyses it with AI in the background. The response
// comes back straight away with the analysis still PENDING.
export const POST = withErrorHandling(async (request: NextRequest) => {
  const input = leadCreateSchema.parse(await readJsonBody(request));
  const lead = await createLead(input);
  await scheduleAnalysis(lead.id, "LEAD_CREATED");
  return successResponse(await getLead(lead.id), 201);
});
