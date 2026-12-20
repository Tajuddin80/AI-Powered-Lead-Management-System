import { Suspense } from "react";
import { LeadsDashboard, TableSkeleton } from "@/features/leads/components/leads-dashboard";

export default function HomePage() {
  // The dashboard reads filters from the URL (useSearchParams), which is only
  // known at request time; Suspense lets the page shell be prerendered.
  return (
    <Suspense fallback={<TableSkeleton />}>
      <LeadsDashboard />
    </Suspense>
  );
}
