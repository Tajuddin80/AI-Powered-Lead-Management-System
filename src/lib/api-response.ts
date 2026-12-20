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

/** Converts any thrown value into the standard error response. Logs 5xx errors. */
export function errorResponse(err: unknown) {
  const { status, body } = toErrorBody(classifyInfrastructureError(err));
  if (status >= 500) {
    logServerError(body.error.code, err);
  }
  return NextResponse.json<ApiErrorBody>(body, { status });
}

/**
 * Wraps a route handler so every thrown error becomes the standard JSON
 * error response, instead of each route repeating try/catch.
 */
export function withErrorHandling<Args extends unknown[]>(
  handler: (...args: Args) => Promise<Response>,
) {
  return async (...args: Args): Promise<Response> => {
    try {
      return await handler(...args);
    } catch (err) {
      // Next.js uses thrown errors for control flow (e.g. stopping a
      // prerender); those must reach Next.js, not become a 500.
      unstable_rethrow(err);
      return errorResponse(err);
    }
  };
}

/** An unreachable database is an outage (503, retryable), not a server bug (500). */
function classifyInfrastructureError(err: unknown): unknown {
  if (!(err instanceof AppError) && isDatabaseUnavailableError(err)) {
    return new AppError({
      code: "DATABASE_UNAVAILABLE",
      message: "The database is currently unreachable. Please try again shortly.",
      status: 503,
      retryable: true,
      cause: err,
    });
  }
  return err;
}

function logServerError(code: string, err: unknown) {
  // Read process.env directly instead of getEnv(): this runs inside error
  // handling and must not throw when the configuration itself is invalid.
  if (process.env.NODE_ENV === "production") {
    // Database driver messages can contain customer data (e.g. the value
    // that violated a unique constraint), so production logs record only
    // the error type chain, e.g. "AppError <- DriverAdapterError".
    console.error(`[api] ${code}: ${describeErrorChain(err)}`);
  } else {
    console.error(`[api] ${code}:`, err);
  }
}

function describeErrorChain(err: unknown): string {
  const names: string[] = [];
  let current: unknown = err;
  // Depth limit guards against circular `cause` references.
  while (current !== undefined && names.length < 5) {
    names.push(current instanceof Error ? current.name : typeof current);
    current = current instanceof Error ? current.cause : undefined;
  }
  return names.join(" <- ");
}
