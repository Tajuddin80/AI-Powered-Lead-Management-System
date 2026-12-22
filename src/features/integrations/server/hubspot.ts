import { getEnv } from "@/lib/env";

const HUBSPOT_URL = "https://api.hubapi.com";
const TIMEOUT_MS = 15_000;

export interface HubSpotContactInput {
  firstName: string;
  lastName: string | null;
  email: string;
  phone: string | null;
  company: string | null;
}

export interface HubSpotSyncResult {
  externalId: string;
  operation: "CREATED" | "UPDATED";
  httpStatus: number;
}

export class HubSpotError extends Error {
  constructor(
    readonly code: "CONFIG_ERROR" | "AUTH_ERROR" | "RATE_LIMITED" | "VALIDATION_ERROR" | "NOT_FOUND" | "TIMEOUT" | "PROVIDER_ERROR",
    message: string,
    readonly httpStatus?: number,
    readonly retryable = false,
  ) {
    super(message);
    this.name = "HubSpotError";
  }
}

export function contactProperties(input: HubSpotContactInput): Record<string, string> {
  return {
    email: input.email,
    firstname: input.firstName,
    lastname: input.lastName ?? "",
    phone: input.phone ?? "",
    company: input.company ?? "",
  };
}

export async function syncHubSpotContact(input: HubSpotContactInput, externalId?: string | null): Promise<HubSpotSyncResult> {
  const token = getEnv().HUBSPOT_ACCESS_TOKEN;
  if (!token) throw new HubSpotError("CONFIG_ERROR", "HUBSPOT_ACCESS_TOKEN is not configured.");

  const properties = contactProperties(input);
  if (externalId) {
    const response = await hubspotRequest(`/crm/v3/objects/contacts/${encodeURIComponent(externalId)}`, token, {
      method: "PATCH",
      body: JSON.stringify({ properties }),
    });
    return { externalId: readContactId(response.body, externalId), operation: "UPDATED", httpStatus: response.status };
  }

  const existing = await findContactByEmail(input.email, token);
  if (existing) {
    const response = await hubspotRequest(`/crm/v3/objects/contacts/${encodeURIComponent(existing)}`, token, {
      method: "PATCH",
      body: JSON.stringify({ properties }),
    });
    return { externalId: readContactId(response.body, existing), operation: "UPDATED", httpStatus: response.status };
  }

  const response = await hubspotRequest("/crm/v3/objects/contacts", token, {
    method: "POST",
    body: JSON.stringify({ properties }),
  });
  return { externalId: readContactId(response.body), operation: "CREATED", httpStatus: response.status };
}

async function findContactByEmail(email: string, token: string): Promise<string | null> {
  const response = await hubspotRequest("/crm/v3/objects/contacts/search", token, {
    method: "POST",
    body: JSON.stringify({
      filterGroups: [{ filters: [{ propertyName: "email", operator: "EQ", value: email }] }],
      limit: 1,
      properties: ["hs_object_id"],
    }),
  });
  const results = (response.body as { results?: unknown }).results;
  if (!Array.isArray(results) || !results[0] || typeof results[0] !== "object") return null;
  const id = (results[0] as { id?: unknown }).id;
  return typeof id === "string" && id ? id : null;
}

async function hubspotRequest(path: string, token: string, init: RequestInit): Promise<{ status: number; body: unknown }> {
  let response: Response;
  try {
    response = await fetch(`${HUBSPOT_URL}${path}`, {
      ...init,
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    if (err instanceof Error && err.name === "TimeoutError") {
      throw new HubSpotError("TIMEOUT", "HubSpot did not respond in time.", undefined, true);
    }
    throw new HubSpotError("PROVIDER_ERROR", "Could not reach HubSpot.", undefined, true);
  }

  const body = await response.json().catch(() => null);
  if (!response.ok) throw hubspotHttpError(response.status);
  return { status: response.status, body };
}

function hubspotHttpError(status: number): HubSpotError {
  if (status === 401 || status === 403) return new HubSpotError("AUTH_ERROR", "HubSpot rejected the access token.", status);
  if (status === 404) return new HubSpotError("NOT_FOUND", "The HubSpot contact was not found.", status);
  if (status === 429) return new HubSpotError("RATE_LIMITED", "HubSpot rate limit reached. Try again later.", status, true);
  if (status === 400 || status === 409) return new HubSpotError("VALIDATION_ERROR", "HubSpot rejected the contact data.", status);
  return new HubSpotError("PROVIDER_ERROR", `HubSpot returned HTTP ${status}.`, status, status >= 500);
}

function readContactId(body: unknown, fallback?: string): string {
  const id = body && typeof body === "object" ? (body as { id?: unknown }).id : undefined;
  if (typeof id === "string" && id) return id;
  if (fallback) return fallback;
  throw new HubSpotError("PROVIDER_ERROR", "HubSpot returned a contact without an ID.");
}
