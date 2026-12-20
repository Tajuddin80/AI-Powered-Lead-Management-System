// A new connection to the hosted dev database sometimes stalls past the 5 s
// connect timeout. Open one before the tests start, with a couple of retries,
// so one slow connect doesn't fail the whole run.
import { beforeAll } from "vitest";
import { getDb } from "@/lib/db";

beforeAll(async () => {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      await getDb().$queryRaw`SELECT 1`;
      return;
    } catch (err) {
      if (attempt === 3) throw err;
    }
  }
});
