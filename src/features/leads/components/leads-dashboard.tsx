"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import useSWR from "swr";
import { Alert, Button, buttonClasses, Skeleton } from "@/components/ui";
import { CategoryBadge } from "@/features/analysis/components/category-badge";
import { isAnalysisRunning, LEAD_CATEGORIES, LEAD_CATEGORY_LABELS, type LeadCategory } from "@/features/analysis/types";
import { leadKeys, leadsApi, type LeadListParams } from "@/features/leads/api-client";
import { StatusBadge } from "@/features/leads/components/status-badge";
import { formatDate, fullName } from "@/features/leads/format";
import { LEAD_STATUS_LABELS, LEAD_STATUSES, type LeadStatus } from "@/features/leads/status";
import type { LeadDto } from "@/features/leads/types";

const PAGE_SIZE = 10;

// Filters live in the URL (?status=&category=&q=&page=) so a filtered view can
// be bookmarked and the back button works. A bad value typed into the URL just
// gets a 400 from the API, shown as an error.
export function LeadsDashboard() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const params: LeadListParams = {
    status: (searchParams.get("status") as LeadStatus) || undefined,
    category: (searchParams.get("category") as LeadCategory) || undefined,
    q: searchParams.get("q") || undefined,
    page: Number(searchParams.get("page")) || 1,
    pageSize: PAGE_SIZE,
  };
  const hasFilters = Boolean(params.status || params.category || params.q);

  const { data, error, isLoading, mutate } = useSWR(leadKeys.list(params), ([, query]) => leadsApi.list(query), {
    keepPreviousData: true,
    // Poll while any lead on this page is still being analysed.
    refreshInterval: (latest) => (latest?.items.some((lead) => isAnalysisRunning(lead.latestAnalysis)) ? 3000 : 0),
  });

  // Changing anything except the page goes back to page 1.
  function updateUrl(changes: Record<string, string | number | null>) {
    const query = new URLSearchParams(searchParams);
    query.delete("page");
    for (const [key, value] of Object.entries(changes)) {
      if (value) query.set(key, String(value));
      else query.delete(key);
    }
    const qs = query.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  // Update the input right away, but only search after the user stops typing.
  const [search, setSearch] = useState(params.q ?? "");
  const searchTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    const timer = searchTimer;
    return () => clearTimeout(timer.current); // don't change the URL after leaving the page
  }, []);

  function onSearchChange(value: string) {
    setSearch(value);
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => updateUrl({ q: value.trim() || null }), 300);
  }

  function clearFilters() {
    clearTimeout(searchTimer.current);
    setSearch("");
    updateUrl({ status: null, category: null, q: null });
  }

  const counts = data?.statusCounts;
  const allCount = counts ? Object.values(counts).reduce((sum, n) => sum + n, 0) : undefined;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          Leads<span className="text-accent-text">.</span>
        </h1>
        <p className="mt-1 text-sm text-muted">Every lead is rated Hot, Warm or Cold by AI as soon as it comes in.</p>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by status">
          <FilterTab label="All" count={allCount} active={!params.status} onClick={() => updateUrl({ status: null })} />
          {LEAD_STATUSES.map((status) => (
            <FilterTab
              key={status}
              label={LEAD_STATUS_LABELS[status]}
              count={counts?.[status]}
              active={params.status === status}
              onClick={() => updateUrl({ status })}
            />
          ))}
        </div>
        <div className="flex w-full gap-2 lg:w-auto">
          <label htmlFor="lead-category" className="sr-only">
            AI rating
          </label>
          <select
            id="lead-category"
            value={params.category ?? ""}
            onChange={(event) => updateUrl({ category: event.target.value || null })}
            className="h-10 rounded-md border border-border-strong bg-surface px-2 text-sm focus:border-accent"
          >
            <option value="">All ratings</option>
            {LEAD_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {LEAD_CATEGORY_LABELS[category]}
              </option>
            ))}
          </select>
          <label htmlFor="lead-search" className="sr-only">
            Search leads
          </label>
          <input
            id="lead-search"
            type="search"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Search name, email or company"
            maxLength={100}
            className="h-10 w-full rounded-md border border-border-strong bg-surface px-3 text-sm placeholder:text-muted focus:border-accent lg:w-72"
          />
        </div>
      </div>

      {error ? (
        <Alert
          tone="error"
          title="Couldn't load leads"
          action={
            <Button size="sm" variant="secondary" onClick={() => mutate()}>
              Retry
            </Button>
          }
        >
          {error.message}
        </Alert>
      ) : null}

      {/* While a new filter loads, keep showing the previous rows (keepPreviousData). */}
      {!data ? (
        isLoading && <TableSkeleton />
      ) : data.items.length === 0 ? (
        <EmptyState filtered={hasFilters} onClear={clearFilters} />
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border border-border">
            {/* On phones only Name and Status are columns; the company moves under the name. */}
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-surface text-xs tracking-wide whitespace-nowrap text-muted uppercase">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">Name</th>
                  <th scope="col" className="hidden px-4 py-3 font-medium sm:table-cell">Company</th>
                  <th scope="col" className="px-4 py-3 font-medium">AI rating</th>
                  <th scope="col" className="px-4 py-3 font-medium">Status</th>
                  <th scope="col" className="hidden px-4 py-3 font-medium md:table-cell">Received</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.items.map((lead) => (
                  <tr key={lead.id} className="transition-colors hover:bg-surface">
                    <td className="max-w-0 px-4 py-3 sm:max-w-none">
                      <Link href={`/leads/${lead.id}`} className="font-medium hover:text-accent-text">
                        {fullName(lead)}
                      </Link>
                      <div className="truncate text-xs text-muted">{lead.email}</div>
                      {lead.company ? <div className="truncate text-xs text-muted sm:hidden">{lead.company}</div> : null}
                    </td>
                    <td className="hidden px-4 py-3 sm:table-cell">{lead.company ?? <span className="text-muted">—</span>}</td>
                    <td className="w-px px-4 py-3">
                      <AiRating lead={lead} />
                    </td>
                    <td className="w-px px-4 py-3">
                      <StatusBadge status={lead.status} />
                    </td>
                    <td className="hidden px-4 py-3 whitespace-nowrap text-muted md:table-cell">{formatDate(lead.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={data.pagination.page}
            totalPages={data.pagination.totalPages}
            total={data.pagination.total}
            onPage={(page) => updateUrl({ page })}
          />
        </>
      )}
    </div>
  );
}

function AiRating({ lead }: { lead: LeadDto }) {
  if (isAnalysisRunning(lead.latestAnalysis)) {
    return <span className="animate-pulse text-xs whitespace-nowrap text-muted">Analyzing…</span>;
  }
  if (lead.analysis?.category) return <CategoryBadge category={lead.analysis.category} />;
  if (lead.latestAnalysis?.status === "FAILED") return <span className="text-xs text-danger">Failed</span>;
  return <span className="text-muted">—</span>;
}

function FilterTab({
  label,
  count,
  active,
  onClick,
}: {
  label: string;
  count: number | undefined;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-sm transition-colors ${
        active
          ? "border-accent bg-accent font-semibold text-accent-foreground"
          : "border-border-strong text-foreground hover:border-accent hover:text-accent-text"
      }`}
    >
      {label}
      {count !== undefined ? <span className={active ? "" : "text-muted"}>{count}</span> : null}
    </button>
  );
}

function Pagination({
  page,
  totalPages,
  total,
  onPage,
}: {
  page: number;
  totalPages: number;
  total: number;
  onPage: (page: number) => void;
}) {
  return (
    <nav className="flex flex-wrap items-center justify-between gap-3 text-sm" aria-label="Pagination">
      <span className="text-muted">
        {total} {total === 1 ? "lead" : "leads"} · page {page} of {totalPages}
      </span>
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Previous
        </Button>
        <Button size="sm" variant="secondary" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>
          Next
        </Button>
      </div>
    </nav>
  );
}

function EmptyState({ filtered, onClear }: { filtered: boolean; onClear: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border-strong px-6 py-16 text-center">
      {filtered ? (
        <>
          <p className="font-medium">No leads match these filters.</p>
          <Button variant="secondary" size="sm" onClick={onClear}>
            Clear filters
          </Button>
        </>
      ) : (
        <>
          <p className="text-lg font-medium">No leads yet</p>
          <p className="max-w-sm text-sm text-muted">Add your first lead to start tracking it through the pipeline.</p>
          <Link href="/leads/new" className={buttonClasses("primary")}>
            + New lead
          </Link>
        </>
      )}
    </div>
  );
}

export function TableSkeleton() {
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border p-4" aria-busy="true" aria-label="Loading leads">
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="flex items-center gap-4">
          <Skeleton className="h-4 w-1/4" />
          <Skeleton className="h-4 w-1/5" />
          <Skeleton className="h-5 w-20 rounded-full" />
          <Skeleton className="ml-auto h-4 w-24" />
        </div>
      ))}
    </div>
  );
}
