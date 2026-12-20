// Prisma CLI configuration (Prisma 7). Loads .env so `prisma migrate` and
// `prisma generate` see DATABASE_URL without extra shell setup.
import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: env("DATABASE_URL"),
  },
});
