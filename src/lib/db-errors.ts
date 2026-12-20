/**
 * Classifies database errors from Prisma 7 + the pg driver adapter.
 * The shapes handled here were checked against real failures (duplicate key,
 * missing record, unreachable server, connect timeout), not assumed.
 */
import { Prisma } from "@/generated/prisma/client";

/** Prisma codes meaning "the database can't be reached right now". */
const UNAVAILABLE_CODES = new Set(["P1001", "P1002", "P1008", "P1017"]);

/** Driver-adapter error kinds with the same meaning (raw queries report these as P2010). */
const UNAVAILABLE_KINDS = new Set([
  "DatabaseNotReachable",
  "ConnectionClosed",
  "SocketTimeout",
  "TooManyConnections",
]);

interface DriverAdapterCause {
  kind?: string;
  constraint?: { index?: string };
}

function driverAdapterCause(err: Prisma.PrismaClientKnownRequestError): DriverAdapterCause | undefined {
  const meta = err.meta as { driverAdapterError?: { cause?: DriverAdapterCause } } | undefined;
  return meta?.driverAdapterError?.cause;
}

/** True when the error means the database is down or unreachable (worth retrying later). */
export function isDatabaseUnavailableError(err: unknown): boolean {
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    const kind = driverAdapterCause(err)?.kind;
    return UNAVAILABLE_CODES.has(err.code) || (kind !== undefined && UNAVAILABLE_KINDS.has(kind));
  }
  if (err instanceof Prisma.PrismaClientInitializationError) {
    return true;
  }
  // pg's own connect timeout (connectionTimeoutMillis) reaches us as a plain
  // Error that Prisma doesn't wrap, so it can only be recognised by message.
  return err instanceof Error && err.message.startsWith("Connection terminated due to connection timeout");
}

/** True when a unique index rejected the write. Pass `index` to require a specific one. */
export function isUniqueViolation(err: unknown, index?: string): boolean {
  if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== "P2002") {
    return false;
  }
  return index === undefined || driverAdapterCause(err)?.constraint?.index === index;
}

/** True when an update/delete matched no row (missing, or its `where` no longer matches). */
export function isRecordNotFound(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2025";
}
