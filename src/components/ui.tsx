/**
 * Small set of styled building blocks. They only use the theme tokens from
 * globals.css, so they follow the dark/light switch automatically.
 */
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md";

const VARIANT_CLASSES: Record<Variant, string> = {
  primary: "bg-accent font-semibold text-accent-foreground hover:bg-accent-hover",
  secondary: "border border-border-strong text-foreground hover:border-accent hover:text-accent-text",
  ghost: "text-muted hover:bg-surface-raised hover:text-foreground",
  danger: "border border-danger text-danger hover:bg-danger-soft",
};

const SIZE_CLASSES: Record<Size, string> = {
  sm: "h-8 px-3 text-sm",
  md: "h-10 px-4 text-sm",
};

/** Button styling, also usable on <Link> so links can look like buttons. */
export function buttonClasses(variant: Variant = "primary", size: Size = "md", extra = ""): string {
  return `inline-flex items-center justify-center gap-2 rounded-md whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${extra}`;
}

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  return <button type={type} className={buttonClasses(variant, size, className)} {...props} />;
}

interface FieldProps {
  id: string;
  label: string;
  error?: string;
  hint?: ReactNode;
  required?: boolean;
}

function FieldShell({ id, label, error, hint, required, children }: FieldProps & { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
        {required ? (
          <span className="text-accent-text" aria-hidden="true">
            {" "}
            *
          </span>
        ) : (
          <span className="font-normal text-muted"> (optional)</span>
        )}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-sm text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function controlProps(id: string, error?: string, hint?: ReactNode) {
  return {
    id,
    name: id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${id}-error` : hint ? `${id}-hint` : undefined,
    className: `w-full rounded-md border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted transition-colors focus:border-accent ${
      error ? "border-danger" : "border-border-strong"
    }`,
  };
}

export function TextField({
  id,
  label,
  error,
  hint,
  required,
  ...input
}: FieldProps & Omit<InputHTMLAttributes<HTMLInputElement>, "id">) {
  return (
    <FieldShell id={id} label={label} error={error} hint={hint} required={required}>
      <input {...controlProps(id, error, hint)} aria-required={required} {...input} />
    </FieldShell>
  );
}

export function TextAreaField({
  id,
  label,
  error,
  hint,
  required,
  ...textarea
}: FieldProps & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id">) {
  return (
    <FieldShell id={id} label={label} error={error} hint={hint} required={required}>
      <textarea {...controlProps(id, error, hint)} aria-required={required} {...textarea} />
    </FieldShell>
  );
}

const ALERT_TONES = {
  error: "border-danger bg-danger-soft",
  success: "border-accent bg-accent-soft",
  info: "border-border-strong bg-surface",
} as const;

export function Alert({
  tone = "error",
  title,
  children,
  action,
}: {
  tone?: keyof typeof ALERT_TONES;
  title?: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`flex flex-wrap items-center justify-between gap-3 rounded-md border px-4 py-3 text-sm ${ALERT_TONES[tone]}`}
    >
      <div>
        {title ? <p className="font-medium">{title}</p> : null}
        {children ? <div className={title ? "text-muted" : undefined}>{children}</div> : null}
      </div>
      {action}
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={`animate-pulse rounded bg-surface-raised ${className}`} />;
}
