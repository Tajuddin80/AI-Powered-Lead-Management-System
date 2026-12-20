/**
 * Lead status rules: the sales pipeline a lead moves through.
 *
 * Client-safe (no server imports): the API enforces these rules, and the UI
 * uses the same map to offer only the moves that are allowed.
 */
import { LeadStatus } from "@/generated/prisma/enums";

export { LeadStatus };

/** Statuses in pipeline order. */
export const LEAD_STATUSES: readonly LeadStatus[] = [
  LeadStatus.NEW,
  LeadStatus.CONTACTED,
  LeadStatus.QUALIFIED,
  LeadStatus.CLOSED,
];

export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  NEW: "New",
  CONTACTED: "Contacted",
  QUALIFIED: "Qualified",
  CLOSED: "Closed",
};

/**
 * Allowed status changes.
 * - Forward through the funnel: New → Contacted → Qualified.
 * - Any open lead can be Closed (won, lost or spam).
 * - A lead must be contacted before it can be qualified.
 * - Qualified can step back to Contacted if qualification falls through.
 * - A Closed lead can be reopened; it returns to Contacted, since it was
 *   already worked once.
 */
export const LEAD_STATUS_TRANSITIONS: Record<LeadStatus, readonly LeadStatus[]> = {
  NEW: [LeadStatus.CONTACTED, LeadStatus.CLOSED],
  CONTACTED: [LeadStatus.QUALIFIED, LeadStatus.CLOSED],
  QUALIFIED: [LeadStatus.CONTACTED, LeadStatus.CLOSED],
  CLOSED: [LeadStatus.CONTACTED],
};

/** True when `from → to` is allowed. Keeping the same status is always allowed (no-op). */
export function canTransition(from: LeadStatus, to: LeadStatus): boolean {
  return from === to || LEAD_STATUS_TRANSITIONS[from].includes(to);
}
