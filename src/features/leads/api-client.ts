/**
 * Browser-side client for the /api/leads endpoints. It unwraps the
 * { success, data | error } envelope and turns every failure, including
 * network errors, into an ApiError the UI can render.
 */
import type { LeadStatus } from "@/features/leads/status";
import type { LeadDto, LeadListResult } from "@/features/leads/types";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly retryable: boolean,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }

  /** Per-field messages from a VALIDATION_ERROR or EMAIL_ALREADY_EXISTS response. */
  fieldErrors(): Record<string, string> {
    const errors: Record<string, string> = {};
    if (Array.isArray(this.details)) {
      for (const detail of this.details as { field?: unknown; message?: unknown }[]) {
        if (typeof detail.field === "string" && typeof detail.message === "string") {
          errors[detail.field] ??= detail.message;
        }
      }
    }
    return errors;
  }
}

/** Form values as typed by the user; the API trims and normalises them. */
export interface LeadInput {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  company: string;
  message: string;
}

export interface LeadListParams {
  status?: LeadStatus;
  q?: string;
  page?: number;
  pageSize?: number;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      headers: init.body ? { "content-type": "application/json" } : undefined,
    });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "Can't reach the server. Check your connection and try again.", true);
  }

  const body = await response.json().catch(() => null);
  if (response.ok && body?.success === true) {
    return body.data as T;
  }
  const error = body?.error;
  throw new ApiError(
    response.status,
    typeof error?.code === "string" ? error.code : "UNKNOWN_ERROR",
    typeof error?.message === "string" ? error.message : `Request failed (HTTP ${response.status}).`,
    Boolean(error?.retryable) || response.status >= 500,
    error?.details,
  );
}

const leadPath = (id: string) => `/api/leads/${encodeURIComponent(id)}`;

export const leadsApi = {
  list(params: LeadListParams): Promise<LeadListResult> {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== "") query.set(key, String(value));
    }
    return request(`/api/leads?${query}`);
  },
  get: (id: string): Promise<LeadDto> => request(leadPath(id)),
  create: (input: LeadInput): Promise<LeadDto> =>
    request("/api/leads", { method: "POST", body: JSON.stringify(input) }),
  update: (id: string, patch: Partial<LeadInput> & { status?: LeadStatus }): Promise<LeadDto> =>
    request(leadPath(id), { method: "PATCH", body: JSON.stringify(patch) }),
  remove: (id: string): Promise<{ id: string }> => request(leadPath(id), { method: "DELETE" }),
};

/** SWR cache keys, so every component refreshes the same data the same way. */
export const leadKeys = {
  list: (params: LeadListParams) => ["leads", params] as const,
  detail: (id: string) => ["lead", id] as const,
  isList: (key: unknown) => Array.isArray(key) && key[0] === "leads",
};
