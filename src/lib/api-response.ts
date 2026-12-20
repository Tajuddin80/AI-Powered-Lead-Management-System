import { unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";
import { isDatabaseUnavailableError } from "@/lib/db-errors";
import { AppError, toErrorBody, type ApiErrorBody } from "@/lib/errors";

export interface ApiSuccessBody<T> {
  success: true;
  data: T;
}

export function successResponse<T>(data: T, status = 200) {
  return NextResponse.json<ApiSuccessBody<T>>({ success: true, data }, { status });
}

export function errorResponse(err: unknown) {
  // A database outage is a 503 the client can retry, not a 500.
  if (isDatabaseUnavailableError(err)) {
    err = new AppError({
      code: "DATABASE_UNAVAILABLE",
      message: "The database is currently unreachable. Please try again shortly.",
      status: 503,
      retryable: true,
      cause: err,
    });
  }

  const { status, body } = toErrorBody(err);
  if (status >= 500) logServerError(body.error.code, err);
  return NextResponse.json<ApiErrorBody>(body, { status });
}

// Wraps a route handler so every route returns errors in the same format.
export function withErrorHandling<Args extends unknown[]>(handler: (...args: Args) => Promise<Response>) {
  return async (...args: Args): Promise<Response> => {
    try {
      return await handler(...args);
    } catch (err) {
      unstable_rethrow(err); // let Next.js handle its own internal errors
      return errorResponse(err);
    }
  };
}

function logServerError(code: string, err: unknown) {
  if (process.env.NODE_ENV === "production") {
    // Driver error messages can include customer data (e.g. a duplicate
    // email), so production logs only get the error type.
    console.error(`[api] ${code}: ${errorType(err)}`);
  } else {
    console.error(`[api] ${code}:`, err);
  }
}

function errorType(err: unknown): string {
  if (!(err instanceof Error)) return typeof err;
  return err.cause instanceof Error ? `${err.name} (cause: ${err.cause.name})` : err.name;
}
