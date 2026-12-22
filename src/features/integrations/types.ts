// Shapes returned by the API (dates are ISO strings in JSON).

export type IntegrationProvider = "HUBSPOT";
export type SyncStatus = "PENDING" | "IN_PROGRESS" | "SUCCEEDED" | "FAILED";

export interface IntegrationDto {
  id: string;
  provider: IntegrationProvider;
  externalId: string | null;
  status: SyncStatus;
  lastSyncedAt: string | null;
  lastErrorCode: string | null;
  lastErrorMessage: string | null;
  updatedAt: string;
}

export function isSyncRunning(integration: IntegrationDto | null) {
  return integration?.status === "PENDING" || integration?.status === "IN_PROGRESS";
}
