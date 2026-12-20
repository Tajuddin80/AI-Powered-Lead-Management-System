import { ZodError } from "zod";

/**
 * Error codes the API can return. Clients branch on `code`, never on
 * `message`, so messages can change freely. New codes are added here as
 * features land.
 */
export type ErrorCode =
  | "VALIDATION_ERROR" // 400: body, query or route params failed validation
  | "INVALID_JSON" // 400: request body is not valid JSON
  | "PAYLOAD_TOO_LARGE" // 413: request body exceeds the size limit
  | "NOT_FOUND" // 404: no resource with that ID
  | "EMAIL_ALREADY_EXISTS" // 409: another lead already uses this email
  | "INVALID_STATUS_TRANSITION" // 409: status change not allowed by the pipeline rules
  | "LEAD_MODIFIED" // 409: the lead changed while the update ran; reload and retry
  | "DATABASE_UNAVAILABLE" // 503: database unreachable; retry later
  | "INTERNAL_ERROR"; // 500: unexpected server error

export interface ErrorDetail {
  field: string;
  message: string;
}

export interface ApiErrorBody {
  success: false;
  error: {
    code: ErrorCode;
    message: string;
    /** True when the same request may succeed if retried later. */
    retryable: boolean;
    details?: unknown;
  };
}

interface AppErrorOptions {
  code: ErrorCode;
  message: string;
  status: number;
  retryable?: boolean;
  details?: unknown;
  /** The underlying error. Kept for server-side debugging, never sent to clients. */
  cause?: unknown;
}

/**
 * An error that is safe to show to API clients. Its message and details are
 * returned as-is, so they must never contain secrets or customer data.
 */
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

/** Maps any thrown value to an HTTP status and the standard error body. */
export function toErrorBody(err: unknown): { status: number; body: ApiErrorBody } {
  if (err instanceof AppError) {
    return {
      status: err.status,
      body: {
        success: false,
        error: {
          code: err.code,
          message: err.message,
          retryable: err.retryable,
          ...(err.details === undefined ? {} : { details: err.details }),
        },
      },
    };
  }

  if (err instanceof ZodError) {
    const details: ErrorDetail[] = err.issues.map((issue) => ({
      field: issue.path.length > 0 ? issue.path.map(String).join(".") : "(root)",
      message: issue.message,
    }));
    return {
      status: 400,
      body: {
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "The request contains invalid fields.",
          retryable: false,
          details,
        },
      },
    };
  }

  // Unknown errors (driver errors, bugs, ...) can carry SQL, stack traces
  // or customer data in their message, so clients only get a generic message.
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
