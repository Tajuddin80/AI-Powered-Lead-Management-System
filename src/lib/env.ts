import { z } from "zod";

// Validated on first use, not at import time, so `next build` works without a
// .env file. Errors name the variable but never print its value, because
// values can be secrets (e.g. the password inside DATABASE_URL).

const MISSING = "is missing (see .env.example)";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z
    .string({ error: MISSING })
    .trim()
    .min(1, MISSING)
    .regex(/^postgres(ql)?:\/\//, "must be a postgres:// or postgresql:// URL"),
  // Optional: without a key the app works, but AI analyses fail with CONFIG_ERROR.
  GEMINI_API_KEY: z
    .string()
    .trim()
    .optional()
    .transform((value) => value || undefined),
  GEMINI_MODEL: z.string().trim().min(1).default("gemini-3.5-flash-lite"),
  HUBSPOT_ACCESS_TOKEN: z
    .string()
    .trim()
    .optional()
    .transform((value) => value || undefined),
});

export type Env = z.infer<typeof envSchema>;

export class EnvValidationError extends Error {
  readonly problems: string[];

  constructor(problems: string[]) {
    super(`Invalid environment configuration:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
    this.name = "EnvValidationError";
    this.problems = problems;
  }
}

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    // e.g. "DATABASE_URL is missing (see .env.example)"
    throw new EnvValidationError(result.error.issues.map((issue) => `${issue.path.join(".")} ${issue.message}`));
  }
  return result.data;
}

let cachedEnv: Env | undefined;

export function getEnv(): Env {
  cachedEnv ??= parseEnv(process.env);
  return cachedEnv;
}
