// Lead input validation. Used by the API and reused by the UI forms.
// Max lengths match the column sizes in prisma/schema.prisma.
import { z } from "zod";
import { LeadStatus } from "@/features/leads/status";
import { LeadCategory } from "@/generated/prisma/enums";

export const LEAD_FIELD_LIMITS = {
  firstName: 100,
  lastName: 100,
  email: 254,
  phone: 30,
  company: 200,
  message: 5000,
} as const;

function requiredText(label: string, max: number) {
  return z
    .string({ error: `${label} is required` })
    .trim()
    .min(1, `${label} is required`)
    .max(max, `${label} must be ${max} characters or fewer`);
}

// Empty string becomes null (clears the field). undefined means "not sent",
// which matters for PATCH.
function optionalText(label: string, max: number) {
  return z
    .string()
    .trim()
    .max(max, `${label} must be ${max} characters or fewer`)
    .nullish()
    .transform((value) => (value === "" ? null : value));
}

// Stored lower-cased, which the database also enforces.
const email = z
  .string({ error: "Email is required" })
  .trim()
  .toLowerCase()
  .min(1, "Email is required")
  .max(LEAD_FIELD_LIMITS.email, "Email is too long")
  .pipe(z.email("Enter a valid email address"));

// Digits plus the usual separators, 7 to 15 digits (E.164 max).
const phone = optionalText("Phone", LEAD_FIELD_LIMITS.phone).refine((value) => {
  if (!value) return true;
  const digits = value.replace(/\D/g, "").length;
  return /^\+?[\d\s().-]+$/.test(value) && digits >= 7 && digits <= 15;
}, "Enter a valid phone number: 7–15 digits; spaces and + ( ) - . are allowed");

const status = z.enum(LeadStatus, { error: "Status must be one of NEW, CONTACTED, QUALIFIED or CLOSED" });

// strictObject rejects unknown keys, so a client can't set status (or anything
// else the server owns) when creating a lead.
export const leadCreateSchema = z.strictObject({
  firstName: requiredText("First name", LEAD_FIELD_LIMITS.firstName),
  lastName: optionalText("Last name", LEAD_FIELD_LIMITS.lastName),
  email,
  phone,
  company: optionalText("Company", LEAD_FIELD_LIMITS.company),
  message: requiredText("Message", LEAD_FIELD_LIMITS.message),
});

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

// `?status=` (empty) should behave like no filter.
const blankToUndefined = (value: unknown) => (value === "" ? undefined : value);

export const leadListQuerySchema = z.object({
  status: z.preprocess(blankToUndefined, status.optional()),
  category: z.preprocess(
    blankToUndefined,
    z.enum(LeadCategory, { error: "Category must be one of HOT, WARM or COLD" }).optional(),
  ),
  q: z
    .string()
    .trim()
    .max(100, "Search must be 100 characters or fewer")
    .optional()
    .transform((value) => value || undefined),
  page: z.coerce.number().int().min(1, "Page must be 1 or more").default(1),
  pageSize: z.coerce.number().int().min(1).max(100, "Page size must be between 1 and 100").default(20),
});

export const leadIdParamsSchema = z.object({
  id: z.uuid("Lead ID must be a valid UUID"),
});

export type LeadCreateInput = z.output<typeof leadCreateSchema>;
export type LeadUpdateInput = z.output<typeof leadUpdateSchema>;
export type LeadListQuery = z.output<typeof leadListQuerySchema>;
