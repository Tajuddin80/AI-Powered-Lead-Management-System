// Browser client for /api/leads. Unwraps the { success, data | error }
// envelope and throws ApiError for every failure, network errors included.
import type { AnalysisDto, LeadCategory } from "@/features/analysis/types";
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

  // Validation and duplicate-email errors come with a list of { field, message }.
  fieldErrors(): Record<string, string> {
    const errors: Record<string, string> = {};
    if (Array.isArray(this.details)) {
      for (const { field, message } of this.details as { field: string; message: string }[]) {
        errors[field] ??= message;
      }
    }
    return errors;
  }
}

// Form values as typed; the API trims and normalises them.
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
  category?: LeadCategory;
  q?: string;
  page?: number;
  pageSize?: number;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, init?.body ? { ...init, headers: { "content-type": "application/json" } } : init);
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "Can't reach the server. Check your connection and try again.", true);
  }

  // A proxy error page won't be JSON, so don't let parsing throw.
  const body = await res.json().catch(() => null);
  if (res.ok) return body.data;

  const error = body?.error;
  throw new ApiError(
    res.status,
    error?.code ?? "UNKNOWN_ERROR",
    error?.message ?? `Request failed (HTTP ${res.status}).`,
    error?.retryable ?? res.status >= 500,
    error?.details,
  );
}

const leadUrl = (id: string) => `/api/leads/${encodeURIComponent(id)}`;

export const leadsApi = {
  list(params: LeadListParams): Promise<LeadListResult> {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value) query.set(key, String(value));
    }
    return request(`/api/leads?${query}`);
  },
  get: (id: string): Promise<LeadDto> => request(leadUrl(id)),
  create: (input: LeadInput): Promise<LeadDto> =>
    request("/api/leads", { method: "POST", body: JSON.stringify(input) }),
  update: (id: string, patch: Partial<LeadInput> & { status?: LeadStatus }): Promise<LeadDto> =>
    request(leadUrl(id), { method: "PATCH", body: JSON.stringify(patch) }),
  remove: (id: string): Promise<{ id: string }> => request(leadUrl(id), { method: "DELETE" }),
  analyze: (id: string): Promise<LeadDto> => request(`${leadUrl(id)}/analyze`, { method: "POST" }),
  sync: (id: string): Promise<LeadDto> => request(`${leadUrl(id)}/sync`, { method: "POST" }),
  analyses: (id: string): Promise<AnalysisDto[]> => request(`${leadUrl(id)}/analyses`),
};

// SWR cache keys.
export const leadKeys = {
  list: (params: LeadListParams) => ["leads", params] as const,
  detail: (id: string) => ["lead", id] as const,
  analyses: (id: string, latestRun?: string) => ["analyses", id, latestRun] as const,
  isList: (key: unknown) => Array.isArray(key) && key[0] === "leads",
};
