// Lead pipeline rules. Used by the API to validate status changes and by the
// UI to only show the moves that are allowed.
import { LeadStatus } from "@/generated/prisma/enums";

export { LeadStatus };

export const LEAD_STATUSES: LeadStatus[] = ["NEW", "CONTACTED", "QUALIFIED", "CLOSED"];

export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  NEW: "New",
  CONTACTED: "Contacted",
  QUALIFIED: "Qualified",
  CLOSED: "Closed",
};

// A lead has to be contacted before it can be qualified. Any open lead can be
// closed (won, lost or spam). Qualified can step back to Contacted, and a
// closed lead can be reopened as Contacted.
export const LEAD_STATUS_TRANSITIONS: Record<LeadStatus, LeadStatus[]> = {
  NEW: ["CONTACTED", "CLOSED"],
  CONTACTED: ["QUALIFIED", "CLOSED"],
  QUALIFIED: ["CONTACTED", "CLOSED"],
  CLOSED: ["CONTACTED"],
};

// Keeping the same status is fine (no-op).
export function canTransition(from: LeadStatus, to: LeadStatus) {
  return from === to || LEAD_STATUS_TRANSITIONS[from].includes(to);
}
