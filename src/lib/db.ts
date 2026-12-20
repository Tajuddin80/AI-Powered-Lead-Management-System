import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { getEnv } from "@/lib/env";

// Keep one client on globalThis so Next.js hot reload doesn't open a new
// connection pool on every change.
const globalForDb = globalThis as typeof globalThis & { prisma?: PrismaClient };

function createClient() {
  const { DATABASE_URL, NODE_ENV } = getEnv();
  const adapter = new PrismaPg({
    connectionString: DATABASE_URL,
    connectionTimeoutMillis: 5_000, // fail fast when the database is down
    // pg closes idle connections after 10 s by default. New connections to the
    // hosted dev database sometimes take seconds, so keep them for a minute.
    idleTimeoutMillis: 60_000,
  });
  return new PrismaClient({
    adapter,
    // Prisma's error logs can include query values, so keep them out of production.
    log: NODE_ENV === "development" ? ["warn", "error"] : ["warn"],
  });
}

// Created on first use, so importing this file (e.g. during `next build`)
// doesn't need DATABASE_URL.
export function getDb() {
  globalForDb.prisma ??= createClient();
  return globalForDb.prisma;
}
