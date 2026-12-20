import { LEAD_STATUS_LABELS, type LeadStatus } from "@/features/leads/status";

// Lime marks where attention is needed: outlined for fresh leads, solid for qualified ones.
const STATUS_STYLES: Record<LeadStatus, string> = {
  NEW: "border-accent text-accent-text",
  CONTACTED: "border-border-strong text-foreground",
  QUALIFIED: "border-accent bg-accent text-accent-foreground",
  CLOSED: "border-border text-muted",
};

export function StatusBadge({ status }: { status: LeadStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${STATUS_STYLES[status]}`}
    >
      {LEAD_STATUS_LABELS[status]}
    </span>
  );
}
