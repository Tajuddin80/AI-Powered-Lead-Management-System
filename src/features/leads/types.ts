/**
 * Lead shapes returned by the API. Client-safe: the UI imports these types.
 * Dates are ISO 8601 strings because that's what JSON carries.
 */
import type { LeadStatus } from "@/features/leads/status";

export interface LeadDto {
  id: string;
  firstName: string;
  lastName: string | null;
  email: string;
  phone: string | null;
  company: string | null;
  message: string;
  status: LeadStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Pagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface LeadListResult {
  items: LeadDto[];
  pagination: Pagination;
  /** Leads per status for the current search, ignoring the status filter (for filter tabs). */
  statusCounts: Record<LeadStatus, number>;
}
