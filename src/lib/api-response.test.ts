import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { errorResponse, withErrorHandling } from "@/lib/api-response";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("errorResponse", () => {
  it("turns an unreachable database into a retryable 503", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const err = new Prisma.PrismaClientKnownRequestError("Can't reach database server", {
      code: "P1001",
      clientVersion: "7.10.1",
    });

    const res = errorResponse(err);

    expect(res.status).toBe(503);
    expect((await res.json()).error).toMatchObject({ code: "DATABASE_UNAVAILABLE", retryable: true });
  });

  it("logs only the error type in production, never the message", () => {
    vi.stubEnv("NODE_ENV", "production");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    errorResponse(new Error('duplicate key: email "jane.doe@example.com"'));

    const logged = log.mock.calls.flat().map(String).join(" ");
    expect(logged).toContain("INTERNAL_ERROR");
    expect(logged).not.toContain("jane.doe@example.com");
  });
});

describe("withErrorHandling", () => {
  it("converts a thrown validation error into a 400 response", async () => {
    const handler = withErrorHandling(async () => {
      z.object({ email: z.email() }).parse({ email: "nope" });
      return new Response("unreachable");
    });

    const res = await handler();

    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("VALIDATION_ERROR");
  });
});
