import { ZodError } from "zod";

// Clients should branch on `code`, not on the message text.
export type ErrorCode =
  | "VALIDATION_ERROR" // 400
  | "INVALID_JSON" // 400
  | "PAYLOAD_TOO_LARGE" // 413
  | "NOT_FOUND" // 404
  | "EMAIL_ALREADY_EXISTS" // 409
  | "INVALID_STATUS_TRANSITION" // 409
  | "LEAD_MODIFIED" // 409, reload and retry
  | "ANALYSIS_IN_PROGRESS" // 409, wait for the current run
  | "SYNC_IN_PROGRESS" // 409, wait for the current HubSpot sync
  | "DATABASE_UNAVAILABLE" // 503, retry later
  | "INTERNAL_ERROR"; // 500

export interface ApiErrorBody {
  success: false;
  error: {
    code: ErrorCode;
    message: string;
    retryable: boolean; // true if the same request may work later
    details?: unknown;
  };
}

interface AppErrorOptions {
  code: ErrorCode;
  message: string;
  status: number;
  retryable?: boolean;
  details?: unknown;
  cause?: unknown; // for server logs only, never sent to the client
}

// An error whose message and details are safe to send to the client.
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly retryable: boolean;
  readonly details?: unknown;

  constructor({ code, message, status, retryable = false, details, cause }: AppErrorOptions) {
    super(message, { cause });
    this.name = "AppError";
    this.code = code;
    this.status = status;
    this.retryable = retryable;
    this.details = details;
  }
}

export function toErrorBody(err: unknown): { status: number; body: ApiErrorBody } {
  if (err instanceof AppError) {
    return {
      status: err.status,
      body: {
        success: false,
        error: { code: err.code, message: err.message, retryable: err.retryable, details: err.details },
      },
    };
  }

  if (err instanceof ZodError) {
    return {
      status: 400,
      body: {
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "The request contains invalid fields.",
          retryable: false,
          details: err.issues.map((issue) => ({
            field: issue.path.join(".") || "(root)",
            message: issue.message,
          })),
        },
      },
    };
  }

  // Anything else could contain SQL, stack traces or customer data, so the
  // client only gets a generic message. The real error is logged on the server.
  return {
    status: 500,
    body: {
      success: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected error occurred. Please try again later.",
        retryable: false,
      },
    },
  };
}
