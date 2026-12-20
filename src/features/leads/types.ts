// Shapes returned by the API (dates are ISO strings in JSON).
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
  statusCounts: Record<LeadStatus, number>; // ignores the status filter, for the tab counts
}
