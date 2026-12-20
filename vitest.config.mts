import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Mirror the "@/*" path alias from tsconfig.json.
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    projects: [
      {
        // `npm test`: fast unit tests, no database or network needed.
        extends: true,
        test: {
          name: "unit",
          include: ["src/**/*.test.ts"],
          exclude: [...configDefaults.exclude, "**/*.int.test.ts"],
        },
      },
      {
        // `npm run test:int`: runs against the real database in DATABASE_URL.
        extends: true,
        test: {
          name: "int",
          include: ["tests/**/*.int.test.ts"],
          setupFiles: ["./tests/setup/load-env.ts", "./tests/setup/warm-db.ts"],
          // The database may be remote, so allow for network round-trips.
          testTimeout: 30_000,
          hookTimeout: 30_000,
          // New connections to the hosted dev database occasionally stall past
          // the 5 s connect timeout. Retry a failed test once so that doesn't
          // fail the run; a real bug fails both attempts.
          retry: 1,
          // Test files share one database; run them one at a time.
          fileParallelism: false,
        },
      },
    ],
  },
});
