"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import useSWR, { useSWRConfig } from "swr";
import { Alert, Button, buttonClasses, Skeleton } from "@/components/ui";
import { ApiError, leadKeys, leadsApi } from "@/features/leads/api-client";
import { LeadForm } from "@/features/leads/components/lead-form";
import { StatusBadge } from "@/features/leads/components/status-badge";
import { formatDateTime, fullName } from "@/features/leads/format";
import {
  LEAD_STATUS_LABELS,
  LEAD_STATUS_TRANSITIONS,
  LEAD_STATUSES,
  type LeadStatus,
} from "@/features/leads/status";
import type { LeadDto } from "@/features/leads/types";

type Notice = { tone: "success" | "error"; text: string } | null;

/** One lead: details, status pipeline actions, edit and delete. */
export function LeadDetail({ id }: { id: string }) {
  const router = useRouter();
  const { mutate: mutateGlobal } = useSWRConfig();
  const { data: lead, error, isLoading, mutate } = useSWR(leadKeys.detail(id), ([, leadId]) => leadsApi.get(leadId));
  const [editing, setEditing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);

  if (isLoading) return <LeadDetailSkeleton />;

  if (error && !lead) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) {
      return (
        <div className="flex flex-col items-start gap-4">
          <BackLink />
          <Alert tone="info" title="Lead not found">
            It may have been deleted, or the link is wrong.
          </Alert>
        </div>
      );
    }
    return (
      <div className="flex flex-col items-start gap-4">
        <BackLink />
        <Alert
          tone="error"
          title="Couldn't load this lead"
          action={<Button size="sm" variant="secondary" onClick={() => mutate()}>Retry</Button>}
        >
          {error instanceof Error ? error.message : "Unknown error"}
        </Alert>
      </div>
    );
  }

  if (!lead) return null;

  async function changeStatus(to: LeadStatus) {
    if (!lead) return;
    setPendingAction(to);
    setNotice(null);
    try {
      const updated = await leadsApi.update(lead.id, { status: to });
      await Promise.all([mutate(updated, { revalidate: false }), mutateGlobal(leadKeys.isList)]);
      setNotice({ tone: "success", text: `Status changed to ${LEAD_STATUS_LABELS[to]}.` });
    } catch (err) {
      setNotice({ tone: "error", text: err instanceof Error ? err.message : "Couldn't change the status." });
      // If someone else changed the lead, show its latest state.
      if (err instanceof ApiError && (err.code === "LEAD_MODIFIED" || err.code === "INVALID_STATUS_TRANSITION")) {
        await mutate();
      }
    } finally {
      setPendingAction(null);
    }
  }

  async function deleteLead() {
    if (!lead) return;
    setPendingAction("delete");
    setNotice(null);
    try {
      await leadsApi.remove(lead.id);
      await mutateGlobal(leadKeys.isList);
      router.push("/");
    } catch (err) {
      setNotice({ tone: "error", text: err instanceof Error ? err.message : "Couldn't delete the lead." });
      setPendingAction(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <BackLink />

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight break-words sm:text-3xl">{fullName(lead)}</h1>
            <StatusBadge status={lead.status} />
          </div>
          <p className="mt-1 text-sm text-muted">
            {lead.company ? `${lead.company} · ` : ""}
            {lead.email}
          </p>
        </div>
        {!editing ? (
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => { setEditing(true); setNotice(null); }}>
              Edit
            </Button>
            <Button variant="danger" onClick={() => setConfirmingDelete(true)} disabled={confirmingDelete}>
              Delete
            </Button>
          </div>
        ) : null}
      </div>

      {notice ? <Alert tone={notice.tone}>{notice.text}</Alert> : null}

      {confirmingDelete ? (
        <Alert
          tone="error"
          title="Delete this lead?"
          action={
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" onClick={() => setConfirmingDelete(false)} disabled={pendingAction === "delete"}>
                Cancel
              </Button>
              <Button variant="danger" size="sm" onClick={deleteLead} disabled={pendingAction === "delete"}>
                {pendingAction === "delete" ? "Deleting…" : "Delete permanently"}
              </Button>
            </div>
          }
        >
          This also removes its AI analyses and sync history. It can&apos;t be undone.
        </Alert>
      ) : null}

      {editing ? (
        <Card title="Edit lead">
          <LeadForm
            lead={lead}
            onSaved={() => {
              setEditing(false);
              setNotice({ tone: "success", text: "Lead updated." });
            }}
            onCancel={() => setEditing(false)}
          />
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="flex flex-col gap-6 lg:col-span-2">
            <Card title="Message">
              <p className="text-sm leading-relaxed break-words whitespace-pre-wrap">{lead.message}</p>
            </Card>
            <Card title="Pipeline">
              <PipelineSteps current={lead.status} />
              <StatusActions lead={lead} pendingAction={pendingAction} onChange={changeStatus} />
            </Card>
          </div>
          <Card title="Contact">
            <dl className="flex flex-col gap-4 text-sm">
              <Detail label="Email">
                <a href={`mailto:${lead.email}`} className="break-all hover:text-accent-text">{lead.email}</a>
              </Detail>
              <Detail label="Phone">
                {lead.phone ? <a href={`tel:${lead.phone.replace(/[^\d+]/g, "")}`} className="hover:text-accent-text">{lead.phone}</a> : <Empty />}
              </Detail>
              <Detail label="Company">{lead.company ?? <Empty />}</Detail>
              <Detail label="Received">{formatDateTime(lead.createdAt)}</Detail>
              <Detail label="Last updated">{formatDateTime(lead.updatedAt)}</Detail>
            </dl>
          </Card>
        </div>
      )}
    </div>
  );
}

/** The four stages, with the current one highlighted in lime. */
function PipelineSteps({ current }: { current: LeadStatus }) {
  const currentIndex = LEAD_STATUSES.indexOf(current);
  return (
    <ol className="mb-5 grid grid-cols-4 gap-2" aria-label="Pipeline stages">
      {LEAD_STATUSES.map((status, index) => {
        const isCurrent = status === current;
        const isPast = index < currentIndex;
        return (
          <li key={status} aria-current={isCurrent ? "step" : undefined} className="flex flex-col gap-2">
            <span className={`h-1.5 rounded-full ${isCurrent ? "bg-accent" : isPast ? "bg-accent-text opacity-40" : "bg-surface-raised"}`} />
            <span className={`text-xs ${isCurrent ? "font-semibold text-accent-text" : "text-muted"}`}>
              {LEAD_STATUS_LABELS[status]}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function actionLabel(from: LeadStatus, to: LeadStatus): string {
  if (from === "CLOSED") return "Reopen lead";
  if (to === "CLOSED") return "Close lead";
  if (LEAD_STATUSES.indexOf(to) < LEAD_STATUSES.indexOf(from)) return `Back to ${LEAD_STATUS_LABELS[to]}`;
  return `Mark as ${LEAD_STATUS_LABELS[to].toLowerCase()}`;
}

/** Only the moves the pipeline allows; the main forward move is the lime CTA. */
function StatusActions({
  lead,
  pendingAction,
  onChange,
}: {
  lead: LeadDto;
  pendingAction: string | null;
  onChange: (to: LeadStatus) => void;
}) {
  const moves = LEAD_STATUS_TRANSITIONS[lead.status];
  const forward = LEAD_STATUSES[LEAD_STATUSES.indexOf(lead.status) + 1];
  return (
    <div className="flex flex-wrap gap-2">
      {moves.map((to) => (
        <Button
          key={to}
          size="sm"
          variant={to === forward && to !== "CLOSED" ? "primary" : "secondary"}
          disabled={pendingAction !== null}
          onClick={() => onChange(to)}
        >
          {pendingAction === to ? "Saving…" : actionLabel(lead.status, to)}
        </Button>
      ))}
    </div>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-border bg-surface p-5">
      <h2 className="mb-4 text-xs font-medium tracking-wide text-muted uppercase">{title}</h2>
      {children}
    </section>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5">{children}</dd>
    </div>
  );
}

function Empty() {
  return <span className="text-muted">—</span>;
}

function BackLink() {
  return (
    <Link href="/" className={buttonClasses("ghost", "sm", "-ml-3 self-start")}>
      ← All leads
    </Link>
  );
}

export function LeadDetailSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading lead">
      <Skeleton className="h-8 w-24" />
      <Skeleton className="h-9 w-64" />
      <div className="grid gap-6 lg:grid-cols-3">
        <Skeleton className="h-48 lg:col-span-2" />
        <Skeleton className="h-48" />
      </div>
    </div>
  );
}
