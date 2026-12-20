# AI usage

AI-assisted development tools were permitted for this assessment. This log records, for each build step, which tool was used, what it produced, and what I reviewed or changed before the work was merged.

| Step | AI tool | What it produced | What I reviewed or changed |
| --- | --- | --- | --- |
| 1. Project setup | Claude Code (Claude Opus 5.5), working from my written step specification | Next.js 16.5 scaffold (via `create-next-app`) with a placeholder home page; `docker-compose.yml` (PostgreSQL 16); Prisma 7.10.1 setup (`schema.prisma`, `prisma.config.ts`, lazily created shared client in `src/lib/db.ts`); Zod env validation (`src/lib/env.ts`); shared API response/error format (`src/lib/errors.ts`, `src/lib/api-response.ts`); `GET /api/health`; Vitest config and 8 unit tests; README and this file. It ran lint, typecheck, tests and build, and checked the health endpoint live with the database up (200) and stopped (503). Findings it raised: the `prisma` CLI's npm `latest` tag is a pre-release (so the version was pinned to match `@prisma/client`), and `tsc --noEmit` alone fails on a fresh clone, so `typecheck` runs `next typegen` first. | TODO (Taj) |
