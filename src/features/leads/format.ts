/** Display helpers for leads. Client-safe. */
import type { LeadDto } from "@/features/leads/types";

export function fullName(lead: Pick<LeadDto, "firstName" | "lastName">): string {
  return [lead.firstName, lead.lastName].filter(Boolean).join(" ");
}

const dateTimeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

/** "20 Dec 2026, 18:04" in the viewer's locale and time zone. */
export function formatDateTime(iso: string): string {
  return dateTimeFormat.format(new Date(iso));
}

/** "20 Dec 2026" in the viewer's locale and time zone. */
export function formatDate(iso: string): string {
  return dateFormat.format(new Date(iso));
}
