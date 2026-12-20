import { describe, expect, it } from "vitest";
import { z } from "zod";
import { AppError, toErrorBody } from "@/lib/errors";

describe("toErrorBody", () => {
  it("maps an AppError to its own status, code and retryable flag", () => {
    const err = new AppError({
      code: "DATABASE_UNAVAILABLE",
      message: "The database is currently unreachable.",
      status: 503,
      retryable: true,
    });

    expect(toErrorBody(err)).toEqual({
      status: 503,
      body: {
        success: false,
        error: {
          code: "DATABASE_UNAVAILABLE",
          message: "The database is currently unreachable.",
          retryable: true,
        },
      },
    });
  });

  it("maps a ZodError to 400 VALIDATION_ERROR with one detail per invalid field", () => {
    const schema = z.object({
      name: z.string().min(1, "Name is required"),
      email: z.email("Email must be a valid email address"),
      company: z.string(),
    });
    const result = schema.safeParse({ name: "", email: "not-an-email", company: "Acme" });
    if (result.success) throw new Error("expected validation to fail");

    const { status, body } = toErrorBody(result.error);

    expect(status).toBe(400);
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.retryable).toBe(false);
    expect(body.error.details).toEqual([
      { field: "name", message: "Name is required" },
      { field: "email", message: "Email must be a valid email address" },
    ]);
  });

  it("maps an unknown error to a generic 500 without leaking its message", () => {
    const err = new Error(
      'duplicate key value violates unique constraint: email "jane.doe@example.com"',
    );

    const { status, body } = toErrorBody(err);

    expect(status).toBe(500);
    expect(body.error.code).toBe("INTERNAL_ERROR");
    expect(body.error.retryable).toBe(false);
    expect(JSON.stringify(body)).not.toContain("jane.doe@example.com");
    expect(JSON.stringify(body)).not.toContain("duplicate key");
  });
});
