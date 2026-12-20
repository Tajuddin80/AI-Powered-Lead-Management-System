/**
 * Lead business logic and persistence. Server-only: it uses the database
 * client, so it must never be imported from a client component.
 *
 * Route handlers stay thin (parse input → call this service → respond).
 * The rules live here: email uniqueness, status transitions, and
 * protection against lost updates.
 */
import type { Prisma } from "@/generated/prisma/client";
import { canTransition, LEAD_STATUS_LABELS, LEAD_STATUS_TRANSITIONS, LEAD_STATUSES, type LeadStatus } from "@/features/leads/status";
import type { LeadCreateInput, LeadListQuery, LeadUpdateInput } from "@/features/leads/schemas";
import type { LeadDto, LeadListResult } from "@/features/leads/types";
import { getDb } from "@/lib/db";
import { isRecordNotFound, isUniqueViolation } from "@/lib/db-errors";
import { AppError } from "@/lib/errors";

/** Columns the API exposes. An explicit select means new internal columns never leak by accident. */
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
} satisfies Prisma.LeadSelect;

type LeadRow = Prisma.LeadGetPayload<{ select: typeof leadSelect }>;

/** Name of the unique index on leads.email (from the init migration). */
const EMAIL_UNIQUE_INDEX = "leads_email_key";

export function toLeadDto(row: LeadRow): LeadDto {
  return {
    ...row,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function createLead(input: LeadCreateInput): Promise<LeadDto> {
  // Check first for a clear error; the unique index still guards against two
  // requests creating the same email at the same moment.
  await assertEmailAvailable(input.email);
  try {
    const row = await getDb().lead.create({ data: input, select: leadSelect });
    return toLeadDto(row);
  } catch (err) {
    throw toEmailConflict(err) ?? err;
  }
}

export async function listLeads(query: LeadListQuery): Promise<LeadListResult> {
  const { status, q, page, pageSize } = query;
  const searchWhere: Prisma.LeadWhereInput = q
    ? {
        OR: [
          { firstName: { contains: q, mode: "insensitive" } },
          { lastName: { contains: q, mode: "insensitive" } },
          { email: { contains: q, mode: "insensitive" } },
          { company: { contains: q, mode: "insensitive" } },
        ],
      }
    : {};
  const where: Prisma.LeadWhereInput = status ? { ...searchWhere, status } : searchWhere;

  const db = getDb();
  const [rows, total, groups] = await db.$transaction([
    db.lead.findMany({
      where,
      select: leadSelect,
      // id breaks ties so pages are stable when two leads share a timestamp.
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    db.lead.count({ where }),
    db.lead.groupBy({
      by: ["status"],
      where: searchWhere,
      orderBy: { status: "asc" },
      _count: { _all: true },
    }),
  ]);

  const statusCounts = Object.fromEntries(LEAD_STATUSES.map((s) => [s, 0])) as Record<LeadStatus, number>;
  for (const group of groups) {
    // Inside a batch $transaction Prisma types `_count` loosely (`true | {...}`), hence the guard.
    const count = group._count;
    statusCounts[group.status] = typeof count === "object" ? (count._all ?? 0) : 0;
  }

  return {
    items: rows.map(toLeadDto),
    pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    statusCounts,
  };
}

export async function getLead(id: string): Promise<LeadDto> {
  const row = await getDb().lead.findUnique({ where: { id }, select: leadSelect });
  if (!row) {
    throw leadNotFound();
  }
  return toLeadDto(row);
}

export async function updateLead(id: string, patch: LeadUpdateInput): Promise<LeadDto> {
  const db = getDb();
  const current = await db.lead.findUnique({
    where: { id },
    select: { status: true, email: true, updatedAt: true },
  });
  if (!current) {
    throw leadNotFound();
  }

  if (patch.status !== undefined && !canTransition(current.status, patch.status)) {
    throw invalidTransition(current.status, patch.status);
  }
  if (patch.email !== undefined && patch.email !== current.email) {
    await assertEmailAvailable(patch.email, id);
  }

  try {
    // Optimistic concurrency: the update only applies if the lead is unchanged
    // since we read it. Otherwise a concurrent change (e.g. another status
    // move) could slip past the transition check above.
    const row = await db.lead.update({
      where: { id, updatedAt: current.updatedAt },
      data: patch,
      select: leadSelect,
    });
    return toLeadDto(row);
  } catch (err) {
    if (isRecordNotFound(err)) {
      const stillExists = (await db.lead.count({ where: { id } })) > 0;
      throw stillExists ? leadModified(err) : leadNotFound();
    }
    throw toEmailConflict(err) ?? err;
  }
}

export async function deleteLead(id: string): Promise<{ id: string }> {
  try {
    await getDb().lead.delete({ where: { id }, select: { id: true } });
    return { id };
  } catch (err) {
    if (isRecordNotFound(err)) {
      throw leadNotFound();
    }
    throw err;
  }
}

// ---------------------------------------------------------------------------
// Rules and errors
// ---------------------------------------------------------------------------

async function assertEmailAvailable(email: string, exceptLeadId?: string): Promise<void> {
  const existing = await getDb().lead.findUnique({ where: { email }, select: { id: true } });
  if (existing && existing.id !== exceptLeadId) {
    throw emailAlreadyExists();
  }
}

function toEmailConflict(err: unknown): AppError | undefined {
  return isUniqueViolation(err, EMAIL_UNIQUE_INDEX) ? emailAlreadyExists(err) : undefined;
}

function emailAlreadyExists(cause?: unknown): AppError {
  return new AppError({
    code: "EMAIL_ALREADY_EXISTS",
    message: "A lead with this email already exists.",
    status: 409,
    details: [{ field: "email", message: "A lead with this email already exists." }],
    cause,
  });
}

function leadNotFound(): AppError {
  return new AppError({ code: "NOT_FOUND", message: "Lead not found.", status: 404 });
}

function leadModified(cause: unknown): AppError {
  return new AppError({
    code: "LEAD_MODIFIED",
    message: "This lead was changed by someone else while you were editing. Reload it and try again.",
    status: 409,
    retryable: true,
    cause,
  });
}

function invalidTransition(from: LeadStatus, to: LeadStatus): AppError {
  const allowed = LEAD_STATUS_TRANSITIONS[from];
  return new AppError({
    code: "INVALID_STATUS_TRANSITION",
    message: `A ${LEAD_STATUS_LABELS[from]} lead can't be moved to ${LEAD_STATUS_LABELS[to]}.`,
    status: 409,
    details: { from, to, allowed },
  });
}
