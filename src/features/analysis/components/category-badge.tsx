import { LEAD_CATEGORY_LABELS, type LeadCategory } from "@/features/analysis/types";

// Square corners and caps, so it doesn't look like the rounded status pills.
const CATEGORY_STYLES: Record<LeadCategory, string> = {
  HOT: "border-accent bg-accent text-accent-foreground",
  WARM: "border-accent text-accent-text",
  COLD: "border-border-strong text-muted",
};

export function CategoryBadge({ category }: { category: LeadCategory }) {
  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold tracking-wider uppercase ${CATEGORY_STYLES[category]}`}
    >
      {LEAD_CATEGORY_LABELS[category]}
    </span>
  );
}
