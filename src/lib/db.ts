import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { getEnv } from "@/lib/env";

// Next.js dev hot-reload re-evaluates modules. Caching the client on
// globalThis keeps one connection pool per process instead of leaking a
// new pool on every reload.
const globalForDb = globalThis as typeof globalThis & {
  prisma?: PrismaClient;
};

function createClient(): PrismaClient {
  const { DATABASE_URL, NODE_ENV } = getEnv();
  const adapter = new PrismaPg({
    connectionString: DATABASE_URL,
    // Fail fast when the database is down, so /api/health answers 503
    // in seconds instead of hanging on the default (no) timeout.
    connectionTimeoutMillis: 5_000,
    // Keep idle connections open for a minute (pg's default is 10 s). A new
    // TLS connection to a hosted database usually takes ~250 ms but
    // occasionally stalls for several seconds, so reusing warm connections
    // avoids most of those stalls.
    idleTimeoutMillis: 60_000,
  });
  return new PrismaClient({
    adapter,
    // Prisma's error logs can include query values. Keep them out of
    // production logs; API errors are logged by errorResponse() instead.
    log: NODE_ENV === "development" ? ["warn", "error"] : ["warn"],
  });
}

/**
 * Returns the shared PrismaClient, creating it on first use. Lazy creation
 * means importing this module (e.g. during `next build`) never validates
 * env vars or opens a connection.
 */
export function getDb(): PrismaClient {
  globalForDb.prisma ??= createClient();
  return globalForDb.prisma;
}
