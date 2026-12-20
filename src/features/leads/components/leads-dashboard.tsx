"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import useSWR from "swr";
import { Alert, Button, buttonClasses, Skeleton } from "@/components/ui";
import { leadKeys, leadsApi, type LeadListParams } from "@/features/leads/api-client";
import { StatusBadge } from "@/features/leads/components/status-badge";
import { formatDate, fullName } from "@/features/leads/format";
import { leadListQuerySchema } from "@/features/leads/schemas";
import { LEAD_STATUS_LABELS, LEAD_STATUSES, type LeadStatus } from "@/features/leads/status";

const PAGE_SIZE = 10;
const SEARCH_DEBOUNCE_MS = 300;

/**
 * Leads list with status filter tabs, search and pagination. Filters live in
 * the URL (?status=&q=&page=), so a filtered view can be shared or bookmarked
 * and the back button works.
 */
export function LeadsDashboard() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // The URL is user-editable, so it goes through the same schema as the API.
  const parsed = leadListQuerySchema.safeParse(Object.fromEntries(searchParams));
  const params: LeadListParams = {
    status: parsed.success ? parsed.data.status : undefined,
    q: parsed.success ? parsed.data.q : undefined,
    page: parsed.success ? parsed.data.page : 1,
    pageSize: PAGE_SIZE,
  };
  const hasFilters = Boolean(params.status || params.q);

  const { data, error, isLoading, isValidating, mutate } = useSWR(
    leadKeys.list(params),
    ([, query]) => leadsApi.list(query),
    { keepPreviousData: true },
  );

  function updateUrl(next: { status?: LeadStatus | null; q?: string | null; page?: number }) {
    const query = new URLSearchParams(searchParams);
    for (const key of ["status", "q"] as const) {
      if (key in next) {
        const value = next[key];
        if (value) query.set(key, value);
        else query.delete(key);
      }
    }
    // Changing a filter starts again from page 1.
    if (next.page && next.page > 1) query.set("page", String(next.page));
    else query.delete("page");
    const qs = query.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  // Search: update the input immediately, the URL (and request) after a pause in typing.
  const [search, setSearch] = useState(params.q ?? "");
  const searchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    const timer = searchTimer;
    return () => clearTimeout(timer.current); // don't rewrite the URL after leaving the page
  }, []);

  function onSearchChange(value: string) {
    setSearch(value);
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => updateUrl({ q: value.trim() || null }), SEARCH_DEBOUNCE_MS);
  }

  function clearFilters() {
    clearTimeout(searchTimer.current);
    setSearch("");
    updateUrl({ status: null, q: null });
  }

  const counts = data?.statusCounts;
  const allCount = counts ? Object.values(counts).reduce((sum, n) => sum + n, 0) : undefined;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Leads<span className="text-accent-text">.</span>
          </h1>
          <p className="mt-1 text-sm text-muted">Track every lead from first message to closed deal.</p>
        </div>
        {isValidating && data ? <span className="text-xs text-muted">Refreshing…</span> : null}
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
        <div className="relative w-full lg:w-80">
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
            className="h-10 w-full rounded-md border border-border-strong bg-surface px-3 text-sm placeholder:text-muted focus:border-accent"
          />
        </div>
      </div>

      {error && data ? (
        <Alert tone="error" title="Couldn't refresh the list" action={<Button size="sm" variant="secondary" onClick={() => mutate()}>Retry</Button>}>
          {error.message}
        </Alert>
      ) : null}

      {isLoading && !data ? (
        <TableSkeleton />
      ) : error && !data ? (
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
      ) : data && data.items.length === 0 ? (
        <EmptyState filtered={hasFilters} onClear={clearFilters} />
      ) : data ? (
        <>
          <div className="overflow-x-auto rounded-lg border border-border">
            {/* On phones only Name and Status are columns; the company moves under the name. */}
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-surface text-xs tracking-wide text-muted uppercase">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">Name</th>
                  <th scope="col" className="hidden px-4 py-3 font-medium sm:table-cell">Company</th>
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
      ) : null}
    </div>
  );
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
        {total} {total === 1 ? "lead" : "leads"} · page {Math.min(page, Math.max(totalPages, 1))} of {Math.max(totalPages, 1)}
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
