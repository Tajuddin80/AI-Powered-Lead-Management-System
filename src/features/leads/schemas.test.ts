import { describe, expect, it } from "vitest";
import type { z } from "zod";
import {
  leadCreateSchema,
  leadIdParamsSchema,
  leadListQuerySchema,
  leadUpdateSchema,
} from "@/features/leads/schemas";

/** Field → first error message, for readable assertions. */
function errorsOf(schema: z.ZodType, input: unknown): Record<string, string> {
  const result = schema.safeParse(input);
  if (result.success) return {};
  const errors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const field = issue.path.map(String).join(".") || "(root)";
    errors[field] ??= issue.message;
  }
  return errors;
}

const validLead = {
  firstName: "Jane",
  email: "jane@acme.com",
  message: "We need a CRM for 20 sales reps.",
};

describe("leadCreateSchema", () => {
  it("normalises input: trims text, lower-cases email, turns empty optionals into null", () => {
    const parsed = leadCreateSchema.parse({
      firstName: "  Jane ",
      lastName: "",
      email: "  Jane.Doe@ACME.com ",
      phone: " +1 (555) 123-4567 ",
      company: "  Acme Inc ",
      message: " Need a demo. ",
    });

    expect(parsed).toEqual({
      firstName: "Jane",
      lastName: null,
      email: "jane.doe@acme.com",
      phone: "+1 (555) 123-4567",
      company: "Acme Inc",
      message: "Need a demo.",
    });
  });

  it("reports each missing required field with a readable message", () => {
    expect(errorsOf(leadCreateSchema, {})).toEqual({
      firstName: "First name is required",
      email: "Email is required",
      message: "Message is required",
    });
  });

  it("treats whitespace-only required fields as missing", () => {
    expect(errorsOf(leadCreateSchema, { ...validLead, firstName: "   ", message: "\n" })).toEqual({
      firstName: "First name is required",
      message: "Message is required",
    });
  });

  it("rejects invalid email, phone and over-long values", () => {
    expect(
      errorsOf(leadCreateSchema, {
        ...validLead,
        email: "not-an-email",
        phone: "call me",
        company: "x".repeat(201),
      }),
    ).toEqual({
      email: "Enter a valid email address",
      phone: "Enter a valid phone number: 7–15 digits; spaces and + ( ) - . are allowed",
      company: "Company must be 200 characters or fewer",
    });
  });

  it("rejects phone numbers with too few digits", () => {
    expect(errorsOf(leadCreateSchema, { ...validLead, phone: "12-34" })).toHaveProperty("phone");
  });

  it("rejects fields the client must not set, such as status", () => {
    const errors = errorsOf(leadCreateSchema, { ...validLead, status: "QUALIFIED" });
    expect(errors["(root)"]).toContain("status");
  });
});

describe("leadUpdateSchema", () => {
  it("keeps omitted fields undefined and clears optionals sent as empty strings", () => {
    const parsed = leadUpdateSchema.parse({ company: "", phone: null });
    expect(parsed).toEqual({ company: null, phone: null });
    expect(parsed.firstName).toBeUndefined();
  });

  it("requires at least one field", () => {
    expect(errorsOf(leadUpdateSchema, {})).toEqual({
      "(root)": "Provide at least one field to update",
    });
  });

  it("does not allow clearing required fields", () => {
    expect(errorsOf(leadUpdateSchema, { firstName: null, message: "" })).toEqual({
      firstName: "First name is required",
      message: "Message is required",
    });
  });

  it("accepts a valid status and rejects an unknown one", () => {
    expect(leadUpdateSchema.parse({ status: "CONTACTED" })).toEqual({ status: "CONTACTED" });
    expect(errorsOf(leadUpdateSchema, { status: "WON" })).toHaveProperty("status");
  });
});

describe("leadListQuerySchema", () => {
  it("applies defaults and ignores empty params", () => {
    expect(leadListQuerySchema.parse({ status: "", q: "   " })).toEqual({ page: 1, pageSize: 20 });
  });

  it("coerces numeric strings and trims the search term", () => {
    expect(
      leadListQuerySchema.parse({ status: "NEW", q: " acme ", page: "2", pageSize: "50" }),
    ).toEqual({ status: "NEW", q: "acme", page: 2, pageSize: 50 });
  });

  it("rejects out-of-range or non-numeric paging", () => {
    expect(errorsOf(leadListQuerySchema, { page: "0", pageSize: "500" })).toEqual({
      page: "Page must be 1 or more",
      pageSize: "Page size must be between 1 and 100",
    });
    expect(errorsOf(leadListQuerySchema, { page: "abc" })).toHaveProperty("page");
  });
});

describe("leadIdParamsSchema", () => {
  it("accepts a UUIDv7 and rejects anything else", () => {
    expect(leadIdParamsSchema.parse({ id: "019b3a4c-5d6e-7f80-9a1b-2c3d4e5f6a7b" }).id).toBeTruthy();
    expect(errorsOf(leadIdParamsSchema, { id: "123" })).toEqual({
      id: "Lead ID must be a valid UUID",
    });
  });
});
