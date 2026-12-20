import type { Metadata } from "next";
import Link from "next/link";
import { buttonClasses } from "@/components/ui";
import { LeadForm } from "@/features/leads/components/lead-form";

export const metadata: Metadata = { title: "New lead" };

export default function NewLeadPage() {
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <Link href="/" className={buttonClasses("ghost", "sm", "-ml-3 self-start")}>
        ← All leads
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          New lead<span className="text-accent-text">.</span>
        </h1>
        <p className="mt-1 text-sm text-muted">New leads start in the <span className="text-accent-text">New</span> stage.</p>
      </div>
      <section className="rounded-lg border border-border bg-surface p-5 sm:p-6">
        <LeadForm />
      </section>
    </div>
  );
}
