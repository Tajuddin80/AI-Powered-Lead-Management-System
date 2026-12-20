// Placeholder home page for Step 1. Replaced by the leads dashboard in Step 3.
export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-4 px-6 py-16">
      <h1 className="text-3xl font-semibold tracking-tight">AI Lead Management</h1>
      <p className="text-zinc-600 dark:text-zinc-400">
        Project setup is complete: Next.js, PostgreSQL and Prisma are wired up.
      </p>
      <p>
        {/* Plain <a>, not <Link>: route handlers aren't client-side routes. */}
        <a className="font-medium underline underline-offset-4" href="/api/health">
          Check API health (/api/health)
        </a>
      </p>
    </main>
  );
}
