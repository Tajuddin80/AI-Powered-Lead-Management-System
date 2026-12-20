"use client";

import { useRouter } from "next/navigation";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { useSWRConfig } from "swr";
import { Alert, Button, TextAreaField, TextField } from "@/components/ui";
import { ApiError, leadKeys, leadsApi, type LeadInput } from "@/features/leads/api-client";
import { LEAD_FIELD_LIMITS, leadCreateSchema } from "@/features/leads/schemas";
import type { LeadDto } from "@/features/leads/types";

type Field = keyof LeadInput;
type FieldErrors = Partial<Record<Field, string>>;

const FIELD_ORDER: Field[] = ["firstName", "lastName", "email", "phone", "company", "message"];
const EMPTY: LeadInput = { firstName: "", lastName: "", email: "", phone: "", company: "", message: "" };

function toInput(lead: LeadDto): LeadInput {
  return {
    firstName: lead.firstName,
    lastName: lead.lastName ?? "",
    email: lead.email,
    phone: lead.phone ?? "",
    company: lead.company ?? "",
    message: lead.message,
  };
}

/**
 * Create or edit a lead. Validates instantly with the same Zod schema the API
 * uses, then shows any server-side errors (such as a duplicate email) on the
 * matching field.
 */
export function LeadForm({
  lead,
  onSaved,
  onCancel,
}: {
  /** When given, the form edits this lead; otherwise it creates a new one. */
  lead?: LeadDto;
  onSaved?: (lead: LeadDto) => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const { mutate } = useSWRConfig();
  const [values, setValues] = useState<LeadInput>(() => (lead ? toInput(lead) : EMPTY));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function bind(field: Field) {
    return {
      value: values[field],
      error: errors[field],
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        setValues((current) => ({ ...current, [field]: event.target.value }));
        // Clear a field's error as soon as the user starts fixing it.
        if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }));
      },
    };
  }

  function showErrors(fieldErrors: FieldErrors) {
    setErrors(fieldErrors);
    const first = FIELD_ORDER.find((field) => fieldErrors[field]);
    if (first) document.getElementById(first)?.focus();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const check = leadCreateSchema.safeParse(values);
    if (!check.success) {
      const fieldErrors: FieldErrors = {};
      for (const issue of check.error.issues) {
        const field = issue.path[0] as Field;
        fieldErrors[field] ??= issue.message;
      }
      showErrors(fieldErrors);
      return;
    }

    setSubmitting(true);
    try {
      const saved = lead ? await leadsApi.update(lead.id, values) : await leadsApi.create(values);
      // Refresh every cached list and this lead's detail.
      await Promise.all([mutate(leadKeys.isList), mutate(leadKeys.detail(saved.id), saved, { revalidate: false })]);
      if (onSaved) {
        onSaved(saved);
      } else {
        // With Cache Components, Next.js keeps visited pages mounted (hidden)
        // so their state survives navigation. Clear the form, or the next
        // "New lead" would open pre-filled with this lead's details.
        setValues(EMPTY);
        setErrors({});
        router.push(`/leads/${saved.id}`);
      }
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors()).length > 0) {
        showErrors(err.fieldErrors() as FieldErrors);
      } else {
        setFormError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
      {formError ? <Alert tone="error">{formError}</Alert> : null}

      <div className="grid gap-5 sm:grid-cols-2">
        <TextField id="firstName" label="First name" required autoComplete="given-name" maxLength={LEAD_FIELD_LIMITS.firstName} {...bind("firstName")} />
        <TextField id="lastName" label="Last name" autoComplete="family-name" maxLength={LEAD_FIELD_LIMITS.lastName} {...bind("lastName")} />
        <TextField id="email" label="Email" required type="email" autoComplete="email" maxLength={LEAD_FIELD_LIMITS.email} {...bind("email")} />
        <TextField id="phone" label="Phone" type="tel" autoComplete="tel" maxLength={LEAD_FIELD_LIMITS.phone} hint="e.g. +1 (555) 010-0199" {...bind("phone")} />
        <div className="sm:col-span-2">
          <TextField id="company" label="Company" autoComplete="organization" maxLength={LEAD_FIELD_LIMITS.company} {...bind("company")} />
        </div>
        <div className="sm:col-span-2">
          <TextAreaField
            id="message"
            label="Message"
            required
            rows={6}
            maxLength={LEAD_FIELD_LIMITS.message}
            hint={`${values.message.length.toLocaleString()} / ${LEAD_FIELD_LIMITS.message.toLocaleString()} characters`}
            placeholder="What does the lead need? Team size, timeline, budget…"
            {...bind("message")}
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={submitting}>
          {submitting ? "Saving…" : lead ? "Save changes" : "Create lead"}
        </Button>
        <Button variant="ghost" onClick={onCancel ?? (() => router.back())} disabled={submitting}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
