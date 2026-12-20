import { describe, expect, it } from "vitest";
import { Prisma } from "@/generated/prisma/client";
import { isDatabaseUnavailableError, isRecordNotFound, isUniqueViolation } from "@/lib/db-errors";

// The meta shapes below mirror real errors captured from Prisma 7.10 + @prisma/adapter-pg.
function prismaError(code: string, meta?: Record<string, unknown>) {
  return new Prisma.PrismaClientKnownRequestError("test", { code, clientVersion: "7.10.1", meta });
}

const unreachableMeta = {
  driverAdapterError: { name: "DriverAdapterError", cause: { kind: "DatabaseNotReachable" } },
};

describe("isDatabaseUnavailableError", () => {
  it("recognises an unreachable server (model query and raw query)", () => {
    expect(isDatabaseUnavailableError(prismaError("P1001", unreachableMeta))).toBe(true);
    expect(isDatabaseUnavailableError(prismaError("P2010", unreachableMeta))).toBe(true);
  });

  it("recognises pg's connect timeout, which Prisma doesn't wrap", () => {
    expect(
      isDatabaseUnavailableError(new Error("Connection terminated due to connection timeout")),
    ).toBe(true);
  });

  it("does not treat data errors or unrelated errors as an outage", () => {
    expect(isDatabaseUnavailableError(prismaError("P2002"))).toBe(false);
    expect(isDatabaseUnavailableError(new Error("boom"))).toBe(false);
    expect(isDatabaseUnavailableError("not an error")).toBe(false);
  });
});

describe("isUniqueViolation", () => {
  const emailConflict = prismaError("P2002", {
    driverAdapterError: {
      name: "DriverAdapterError",
      cause: { kind: "UniqueConstraintViolation", constraint: { index: "leads_email_key" } },
    },
  });

  it("matches P2002, optionally on a specific index", () => {
    expect(isUniqueViolation(emailConflict)).toBe(true);
    expect(isUniqueViolation(emailConflict, "leads_email_key")).toBe(true);
    expect(isUniqueViolation(emailConflict, "some_other_key")).toBe(false);
  });

  it("ignores other errors", () => {
    expect(isUniqueViolation(prismaError("P2025"))).toBe(false);
    expect(isUniqueViolation(new Error("duplicate"))).toBe(false);
  });
});

describe("isRecordNotFound", () => {
  it("matches P2025 only", () => {
    expect(isRecordNotFound(prismaError("P2025"))).toBe(true);
    expect(isRecordNotFound(prismaError("P2002"))).toBe(false);
  });
});
