import { z } from "zod";

/**
 * Server-side environment configuration.
 *
 * Validation is lazy: getEnv() validates on first use instead of at import
 * time, so `next build` (which imports server modules) doesn't fail on a
 * machine without a .env file.
 *
 * Every error message below is written by hand and names only the
 * variable. Variable values may be secrets (e.g. a password inside
 * DATABASE_URL), so they must never appear in errors or logs.
 */

const MISSING = "is missing (see .env.example)";

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"], {
      error: 'must be one of "development", "test" or "production"',
    })
    .default("development"),
  DATABASE_URL: z
    .string({ error: MISSING })
    .trim()
    // An empty value (DATABASE_URL="") is treated the same as a missing one.
    .min(1, { error: MISSING })
    .refine(isPostgresUrl, {
      error: "must be a postgres:// or postgresql:// URL",
    }),
});

export type Env = z.infer<typeof envSchema>;

export class EnvValidationError extends Error {
  /** One line per problem, e.g. "DATABASE_URL is missing (see .env.example)". */
  readonly problems: readonly string[];

  constructor(problems: string[]) {
    super(
      `Invalid environment configuration:\n${problems.map((p) => `  - ${p}`).join("\n")}`,
    );
    this.name = "EnvValidationError";
    this.problems = problems;
  }
}

/** Validates an env-like object. Throws EnvValidationError listing every problem. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    // Deliberately not passing the ZodError as `cause`, so no part of the
    // raw input can reach logs through the error chain.
    throw new EnvValidationError(
      result.error.issues.map(
        (issue) => `${issue.path.map(String).join(".")} ${issue.message}`,
      ),
    );
  }
  return result.data;
}

let cachedEnv: Env | undefined;

/** Returns the validated process environment, validating once on first call. */
export function getEnv(): Env {
  cachedEnv ??= parseEnv(process.env);
  return cachedEnv;
}

function isPostgresUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === "postgres:" || protocol === "postgresql:";
  } catch {
    return false;
  }
}
