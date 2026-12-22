// Lead business logic. Server-only (uses the database).
import type { Prisma } from "@/generated/prisma/client";
import { analysisSelect, toAnalysisDto } from "@/features/analysis/server/analysis-service";
import { integrationSelect, toIntegrationDto } from "@/features/integrations/server/integration-service";
import type { LeadCreateInput, LeadListQuery, LeadUpdateInput } from "@/features/leads/schemas";
import { canTransition, LEAD_STATUS_LABELS, LEAD_STATUS_TRANSITIONS, type LeadStatus } from "@/features/leads/status";
import type { LeadDto, LeadListResult } from "@/features/leads/types";
import { getDb } from "@/lib/db";
import { isRecordNotFound, isUniqueViolation } from "@/lib/db-errors";
import { AppError } from "@/lib/errors";

// Only these columns are returned by the API.
const leadSelect = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  phone: true,
  company: true,
  message: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  currentAnalysis: { select: analysisSelect }, // latest successful result
  analyses: { select: analysisSelect, orderBy: { createdAt: "desc" }, take: 1 }, // latest run, any status
  integrations: { where: { provider: "HUBSPOT" }, select: integrationSelect, take: 1 },
} satisfies Prisma.LeadSelect;

type LeadRow = Prisma.LeadGetPayload<{ select: typeof leadSelect }>;

export function toLeadDto({ currentAnalysis, analyses, integrations, ...lead }: LeadRow): LeadDto {
  const latest = analyses[0] ? toAnalysisDto(analyses[0]) : null;
  // A completed latest run is the newest result, so use it directly. Prisma
  // loads relations in separate queries, so right after a run finishes the
  // lead's pointer can briefly still point at the previous result.
  const current = currentAnalysis ? toAnalysisDto(currentAnalysis) : null;

  return {
    ...lead,
    createdAt: lead.createdAt.toISOString(),
    updatedAt: lead.updatedAt.toISOString(),
    analysis: latest?.status === "COMPLETED" ? latest : current,
    latestAnalysis: latest,
    integration: integrations[0] ? toIntegrationDto(integrations[0]) : null,
  };
}

export async function createLead(input: LeadCreateInput): Promise<LeadDto> {
  try {
    const lead = await getDb().lead.create({ data: input, select: leadSelect });
    return toLeadDto(lead);
  } catch (err) {
    // email is the only unique column a client can set
    if (isUniqueViolation(err)) throw emailTaken();
    throw err;
  }
}

export async function listLeads({ status, category, q, page, pageSize }: LeadListQuery): Promise<LeadListResult> {
  const filters: Prisma.LeadWhereInput = {};
  if (q) {
    filters.OR = [
      { firstName: { contains: q, mode: "insensitive" } },
      { lastName: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
      { company: { contains: q, mode: "insensitive" } },
    ];
  }
  if (category) filters.currentAnalysis = { category };
  const where = status ? { ...filters, status } : filters;

  const db = getDb();
  const [leads, total, countsByStatus] = await Promise.all([
    db.lead.findMany({
      where,
      select: leadSelect,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], // id keeps the order stable on equal timestamps
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    db.lead.count({ where }),
    // Counts ignore the status filter so the UI can show a total on every tab.
    db.lead.groupBy({ by: ["status"], where: filters, _count: { _all: true } }),
  ]);

  const statusCounts: Record<LeadStatus, number> = { NEW: 0, CONTACTED: 0, QUALIFIED: 0, CLOSED: 0 };
  for (const row of countsByStatus) {
    statusCounts[row.status] = row._count._all;
  }

  return {
    items: leads.map(toLeadDto),
    pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    statusCounts,
  };
}

export async function getLead(id: string): Promise<LeadDto> {
  const lead = await getDb().lead.findUnique({ where: { id }, select: leadSelect });
  if (!lead) throw leadNotFound();
  return toLeadDto(lead);
}

export async function updateLead(id: string, patch: LeadUpdateInput): Promise<LeadDto> {
  const db = getDb();
  const current = await db.lead.findUnique({ where: { id }, select: { status: true, updatedAt: true } });
  if (!current) throw leadNotFound();

  if (patch.status && !canTransition(current.status, patch.status)) {
    throw invalidTransition(current.status, patch.status);
  }

  try {
    // Only update if nobody changed the lead since we read it, otherwise a
    // parallel status change could slip past the transition check above.
    const lead = await db.lead.update({
      where: { id, updatedAt: current.updatedAt },
      data: patch,
      select: leadSelect,
    });
    return toLeadDto(lead);
  } catch (err) {
    if (isRecordNotFound(err)) throw leadModified();
    if (isUniqueViolation(err)) throw emailTaken();
    throw err;
  }
}

export async function deleteLead(id: string): Promise<{ id: string }> {
  try {
    await getDb().lead.delete({ where: { id } });
    return { id };
  } catch (err) {
    if (isRecordNotFound(err)) throw leadNotFound();
    throw err;
  }
}

function emailTaken() {
  return new AppError({
    code: "EMAIL_ALREADY_EXISTS",
    message: "A lead with this email already exists.",
    status: 409,
    details: [{ field: "email", message: "A lead with this email already exists." }],
  });
}

function leadNotFound() {
  return new AppError({ code: "NOT_FOUND", message: "Lead not found.", status: 404 });
}

function leadModified() {
  return new AppError({
    code: "LEAD_MODIFIED",
    message: "This lead was changed or deleted while you were saving. Reload it and try again.",
    status: 409,
    retryable: true,
  });
}

function invalidTransition(from: LeadStatus, to: LeadStatus) {
  return new AppError({
    code: "INVALID_STATUS_TRANSITION",
    message: `A ${LEAD_STATUS_LABELS[from]} lead can't be moved to ${LEAD_STATUS_LABELS[to]}.`,
    status: 409,
    details: { from, to, allowed: LEAD_STATUS_TRANSITIONS[from] },
  });
}
