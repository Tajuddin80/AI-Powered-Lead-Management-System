// Opens the database connection before any test runs, retrying a few times.
// Against a hosted database a new connection occasionally stalls past the
// app's 5 s connect timeout; one slow handshake shouldn't fail a whole suite.
// Once warm, tests reuse the pooled connection (see idleTimeoutMillis in db.ts).
import { beforeAll } from "vitest";
import { getDb } from "@/lib/db";

const ATTEMPTS = 3;

beforeAll(async () => {
  for (let attempt = 1; ; attempt++) {
    try {
      await getDb().$queryRaw`SELECT 1`;
      return;
    } catch (err) {
      if (attempt >= ATTEMPTS) throw err;
    }
  }
});
