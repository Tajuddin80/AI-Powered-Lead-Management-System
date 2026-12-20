import { describe, expect, it } from "vitest";
import { EnvValidationError, parseEnv } from "@/lib/env";

const VALID_URL = "postgresql://leads:leads@localhost:5432/leads?schema=public";

/** Runs parseEnv and returns the EnvValidationError it throws. */
function captureError(source: Record<string, string | undefined>): EnvValidationError {
  try {
    parseEnv(source);
  } catch (err) {
    if (err instanceof EnvValidationError) return err;
    throw err;
  }
  throw new Error("expected parseEnv to throw");
}

describe("parseEnv", () => {
  it("accepts a valid config and fills in the defaults", () => {
    expect(parseEnv({ DATABASE_URL: VALID_URL })).toEqual({
      NODE_ENV: "development",
      DATABASE_URL: VALID_URL,
      GEMINI_MODEL: "gemini-3.5-flash-lite",
    });
  });

  it("treats an empty GEMINI_API_KEY as not set", () => {
    expect(parseEnv({ DATABASE_URL: VALID_URL, GEMINI_API_KEY: "" }).GEMINI_API_KEY).toBeUndefined();
  });

  it("accepts the postgres:// scheme", () => {
    const url = "postgres://leads:leads@localhost:5432/leads";
    expect(parseEnv({ NODE_ENV: "test", DATABASE_URL: url }).DATABASE_URL).toBe(url);
  });

  it("reports a missing DATABASE_URL by name", () => {
    const err = captureError({ NODE_ENV: "development" });
    expect(err.problems).toEqual(["DATABASE_URL is missing (see .env.example)"]);
    expect(err.message).toContain("DATABASE_URL is missing");
  });

  it("rejects a non-Postgres URL", () => {
    const err = captureError({ DATABASE_URL: "mysql://localhost:3306/leads" });
    expect(err.problems).toEqual(["DATABASE_URL must be a postgres:// or postgresql:// URL"]);
  });

  it("never includes the variable's value in the error text", () => {
    const secretUrl = "mysql://admin:SuperSecret123@db/x";
    const err = captureError({ DATABASE_URL: secretUrl });
    const errorText = [err.message, err.stack ?? "", ...err.problems].join("\n");
    expect(errorText).not.toContain("SuperSecret123");
    expect(errorText).not.toContain(secretUrl);
  });
});
