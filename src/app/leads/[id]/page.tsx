import type { Metadata } from "next";
import { Suspense } from "react";
import { LeadDetail, LeadDetailSkeleton } from "@/features/leads/components/lead-detail";

export const metadata: Metadata = { title: "Lead" };

export default function LeadPage({ params }: PageProps<"/leads/[id]">) {
  // The ID is only known at request time, so reading it must happen inside
  // Suspense (Cache Components). The skeleton is part of the prerendered shell.
  return (
    <Suspense fallback={<LeadDetailSkeleton />}>
      <LeadDetailForParams params={params} />
    </Suspense>
  );
}

async function LeadDetailForParams({ params }: Pick<PageProps<"/leads/[id]">, "params">) {
  const { id } = await params;
  return <LeadDetail id={id} />;
}
