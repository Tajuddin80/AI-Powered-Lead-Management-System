import { NextResponse } from "next/server";
import { toErrorBody, type ApiErrorBody } from "@/lib/errors";

export interface ApiSuccessBody<T> {
  success: true;
  data: T;
}

export function successResponse<T>(data: T, status = 200) {
  return NextResponse.json<ApiSuccessBody<T>>({ success: true, data }, { status });
}

/** Converts any thrown value into the standard error response. Logs 5xx errors. */
export function errorResponse(err: unknown) {
  const { status, body } = toErrorBody(err);
  if (status >= 500) {
    logServerError(body.error.code, err);
  }
  return NextResponse.json<ApiErrorBody>(body, { status });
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
