// Helpers to recognise database errors coming from Prisma + the pg adapter.
// The shapes were checked against real failures, not guessed.
import { Prisma } from "@/generated/prisma/client";

const UNREACHABLE_CODES = ["P1001", "P1002", "P1017"];
// Raw queries report connection problems as P2010 with one of these kinds.
const UNREACHABLE_KINDS = ["DatabaseNotReachable", "ConnectionClosed", "SocketTimeout", "TooManyConnections"];

export function isDatabaseUnavailableError(err: unknown): boolean {
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    const meta = err.meta as { driverAdapterError?: { cause?: { kind?: string } } } | undefined;
    const kind = meta?.driverAdapterError?.cause?.kind ?? "";
    return UNREACHABLE_CODES.includes(err.code) || UNREACHABLE_KINDS.includes(kind);
  }
  // pg's connect timeout comes through as a plain Error that Prisma doesn't wrap.
  return err instanceof Error && err.message.startsWith("Connection terminated due to connection timeout");
}

export function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

// P2025: update/delete matched no row.
export function isRecordNotFound(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2025";
}
