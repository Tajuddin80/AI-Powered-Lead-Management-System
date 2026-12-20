/**
 * Validation for lead input. Client-safe: the API uses these schemas as the
 * source of truth, and the UI reuses them for instant form feedback.
 *
 * Every limit matches a column length in prisma/schema.prisma, so input that
 * passes here never fails on a database length check.
 */
import { z } from "zod";
import { LeadStatus } from "@/features/leads/status";

export const LEAD_FIELD_LIMITS = {
  firstName: 100,
  lastName: 100,
  email: 254,
  phone: 30,
  company: 200,
  message: 5000,
} as const;

const PHONE_CHARACTERS = /^\+?[\d\s().-]+$/;

/** 7–15 digits: the shortest local numbers up to the E.164 maximum. */
function hasValidDigitCount(phone: string): boolean {
  const digits = phone.replace(/\D/g, "").length;
  return digits >= 7 && digits <= 15;
}

const tooLong = (label: string, max: number) => `${label} must be ${max} characters or fewer`;

/** Required free text: trimmed, non-blank, length-limited. */
function requiredText(label: string, max: number) {
  return z
    .string({
      error: (issue) =>
        issue.input === undefined || issue.input === null
          ? `${label} is required`
          : `${label} must be text`,
    })
    .trim()
    .min(1, `${label} is required`)
    .max(max, tooLong(label, max));
}

/**
 * Optional free text. Empty strings become null (so a cleared form field
 * clears the value), and undefined stays undefined ("not provided", which
 * matters for partial updates).
 */
function optionalText(label: string, max: number) {
  return z
    .string({ error: `${label} must be text` })
    .trim()
    .max(max, tooLong(label, max))
    .nullish()
    .transform((value) => (value === undefined ? undefined : value || null));
}

/** Emails are trimmed and lower-cased, matching the database CHECK constraint. */
const email = z
  .string({
    error: (issue) =>
      issue.input === undefined || issue.input === null ? "Email is required" : "Email must be text",
  })
  .trim()
  .toLowerCase()
  .min(1, "Email is required")
  .max(LEAD_FIELD_LIMITS.email, tooLong("Email", LEAD_FIELD_LIMITS.email))
  .pipe(z.email("Enter a valid email address"));

const phone = optionalText("Phone", LEAD_FIELD_LIMITS.phone).refine(
  (value) => value == null || (PHONE_CHARACTERS.test(value) && hasValidDigitCount(value)),
  "Enter a valid phone number: 7–15 digits; spaces and + ( ) - . are allowed",
);

const status = z.enum(LeadStatus, {
  error: "Status must be one of NEW, CONTACTED, QUALIFIED or CLOSED",
});

/**
 * POST /api/leads. Strict: unknown keys are rejected, so clients can't set
 * server-owned fields (status, id, AI results) by adding them to the body.
 * New leads always start as NEW.
 */
export const leadCreateSchema = z.strictObject({
  firstName: requiredText("First name", LEAD_FIELD_LIMITS.firstName),
  lastName: optionalText("Last name", LEAD_FIELD_LIMITS.lastName),
  email,
  phone,
  company: optionalText("Company", LEAD_FIELD_LIMITS.company),
  message: requiredText("Message", LEAD_FIELD_LIMITS.message),
});

/** PATCH /api/leads/:id. Every field is optional, but at least one must be sent. */
export const leadUpdateSchema = z
  .strictObject({
    firstName: requiredText("First name", LEAD_FIELD_LIMITS.firstName).optional(),
    lastName: optionalText("Last name", LEAD_FIELD_LIMITS.lastName),
    email: email.optional(),
    phone,
    company: optionalText("Company", LEAD_FIELD_LIMITS.company),
    message: requiredText("Message", LEAD_FIELD_LIMITS.message).optional(),
    status: status.optional(),
  })
  .refine((patch) => Object.values(patch).some((value) => value !== undefined), {
    error: "Provide at least one field to update",
  });

/** Query-string values arrive as strings; treat `?status=` like an absent param. */
const emptyToUndefined = (value: unknown) => (value === "" ? undefined : value);

/** GET /api/leads query string. */
export const leadListQuerySchema = z.object({
  status: z.preprocess(emptyToUndefined, status.optional()),
  q: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .trim()
      .max(100, "Search must be 100 characters or fewer")
      .optional()
      .transform((value) => value || undefined),
  ),
  page: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int("Page must be a whole number").min(1, "Page must be 1 or more").default(1),
  ),
  pageSize: z.preprocess(
    emptyToUndefined,
    z.coerce
      .number()
      .int("Page size must be a whole number")
      .min(1, "Page size must be between 1 and 100")
      .max(100, "Page size must be between 1 and 100")
      .default(20),
  ),
});

/** Route params for /api/leads/:id. */
export const leadIdParamsSchema = z.object({
  id: z.uuid("Lead ID must be a valid UUID"),
});

export type LeadCreateInput = z.output<typeof leadCreateSchema>;
export type LeadUpdateInput = z.output<typeof leadUpdateSchema>;
export type LeadListQuery = z.output<typeof leadListQuerySchema>;
