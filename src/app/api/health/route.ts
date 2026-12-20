import { connection } from "next/server";
import { errorResponse, successResponse } from "@/lib/api-response";
import { getDb } from "@/lib/db";
import { AppError } from "@/lib/errors";

/**
 * GET /api/health: reports whether the app can reach its database.
 *   200 { status: "ok", database: "up" }
 *   503 DATABASE_UNAVAILABLE (retryable) when the database can't be reached
 */
export async function GET() {
  // With Cache Components enabled, a GET handler with no request-time data
  // is prerendered at build time. connection() makes this check run on
  // every real request instead of returning a stale build-time result.
  await connection();

  try {
    await pingDatabase();
    return successResponse({ status: "ok", database: "up" });
  } catch (err) {
    return errorResponse(err);
  }
}

async function pingDatabase(): Promise<void> {
  // getDb() runs outside the inner try: a configuration error (e.g. missing
  // DATABASE_URL) is a server bug, not an outage, and should surface as a
  // non-retryable 500 rather than a 503.
  const db = getDb();
  try {
    await db.$queryRaw`SELECT 1`;
  } catch (cause) {
    throw new AppError({
      code: "DATABASE_UNAVAILABLE",
      message: "The database is currently unreachable.",
      status: 503,
      retryable: true,
      cause,
    });
  }
}
