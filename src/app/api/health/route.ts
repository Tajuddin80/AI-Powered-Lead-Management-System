import { connection } from "next/server";
import { errorResponse, successResponse } from "@/lib/api-response";
import { getDb } from "@/lib/db";
import { AppError } from "@/lib/errors";

// GET /api/health - 200 if the database answers, otherwise 503.
export async function GET() {
  // Without this, Cache Components would prerender the response at build time.
  await connection();

  try {
    await getDb().$queryRaw`SELECT 1`;
    return successResponse({ status: "ok", database: "up" });
  } catch (err) {
    return errorResponse(
      new AppError({
        code: "DATABASE_UNAVAILABLE",
        message: "The database is currently unreachable.",
        status: 503,
        retryable: true,
        cause: err,
      }),
    );
  }
}
