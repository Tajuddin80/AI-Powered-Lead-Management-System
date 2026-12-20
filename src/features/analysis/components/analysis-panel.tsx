"use client";

import { useState } from "react";
import useSWR from "swr";
import { Alert, Button } from "@/components/ui";
import { CategoryBadge } from "@/features/analysis/components/category-badge";
import { isAnalysisRunning, LEAD_CATEGORY_LABELS, type AnalysisDto } from "@/features/analysis/types";
import { leadKeys, leadsApi, type ApiError } from "@/features/leads/api-client";
import { formatDateTime } from "@/features/leads/format";
import type { LeadDto } from "@/features/leads/types";

const TRIGGER_LABELS: Record<AnalysisDto["trigger"], string> = {
  LEAD_CREATED: "New lead",
  LEAD_UPDATED: "Lead edited",
  MANUAL: "Manual",
};

// The lead's AI analysis: result, progress, failures and history. The parent
// polls the lead while a run is in progress.
export function AnalysisPanel({ lead, onLeadChange }: { lead: LeadDto; onLeadChange: (lead: LeadDto) => void }) {
  const [requesting, setRequesting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { analysis, latestAnalysis } = lead;
  const running = isAnalysisRunning(latestAnalysis);
  const lastRunFailed = latestAnalysis?.status === "FAILED";

  async function analyze() {
    setRequesting(true);
    setError(null);
    try {
      onLeadChange(await leadsApi.analyze(lead.id));
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setRequesting(false);
    }
  }

  return (
    <section className="rounded-lg border border-border bg-surface p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-xs font-medium tracking-wide text-muted uppercase">AI analysis</h2>
        <Button size="sm" variant="secondary" onClick={analyze} disabled={running || requesting}>
          {running || requesting ? "Analyzing…" : lastRunFailed ? "Retry" : analysis ? "Re-analyze" : "Analyze"}
        </Button>
      </div>

      <div className="flex flex-col gap-4">
        {error ? <Alert tone="error">{error}</Alert> : null}

        {running ? (
          <p className="flex items-center gap-2 text-sm text-muted">
            <span className="size-2 animate-pulse rounded-full bg-accent" aria-hidden="true" />
            Analyzing this lead with Gemini…
          </p>
        ) : null}

        {lastRunFailed ? (
          <Alert tone="error" title="The last analysis failed">
            {latestAnalysis.errorMessage}
            {analysis ? " Showing the previous result below." : null}
          </Alert>
        ) : null}

        {analysis?.category ? (
          <AnalysisResult analysis={analysis} />
        ) : !running && !lastRunFailed ? (
          <p className="text-sm text-muted">This lead hasn&apos;t been analysed yet.</p>
        ) : null}

        <AnalysisHistory leadId={lead.id} latestRunId={latestAnalysis?.id} latestStatus={latestAnalysis?.status} />
      </div>
    </section>
  );
}

function AnalysisResult({ analysis }: { analysis: AnalysisDto }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start gap-3">
        {analysis.category ? <CategoryBadge category={analysis.category} /> : null}
        <p className="text-sm leading-relaxed">{analysis.summary}</p>
      </div>
      <p className="text-sm text-muted">
        <span className="font-medium text-foreground">Why: </span>
        {analysis.reason}
      </p>
      <div className="rounded-md border border-accent bg-accent-soft px-4 py-3">
        <p className="text-xs font-medium tracking-wide text-accent-text uppercase">Recommended next step</p>
        <p className="mt-1 text-sm font-medium">{analysis.recommendedAction}</p>
      </div>
      <p className="text-xs text-muted">
        {analysis.model} · prompt {analysis.promptVersion}
        {analysis.latencyMs ? ` · ${(analysis.latencyMs / 1000).toFixed(1)} s` : ""}
        {analysis.inputTokens ? ` · ${analysis.inputTokens + (analysis.outputTokens ?? 0)} tokens` : ""}
        {analysis.completedAt ? ` · ${formatDateTime(analysis.completedAt)}` : ""}
      </p>
    </div>
  );
}

// Loaded only when opened. The key includes the latest run, so it refreshes after a new run.
function AnalysisHistory({ leadId, latestRunId, latestStatus }: { leadId: string; latestRunId?: string; latestStatus?: string }) {
  const [open, setOpen] = useState(false);
  const { data: runs, error } = useSWR(open ? leadKeys.analyses(leadId, `${latestRunId}:${latestStatus}`) : null, () =>
    leadsApi.analyses(leadId),
  );

  if (!latestRunId) return null;

  return (
    <details className="text-sm" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer text-xs text-muted hover:text-foreground">Analysis history</summary>
      <div className="mt-3">
        {error ? (
          <p className="text-danger">{(error as ApiError).message}</p>
        ) : !runs ? (
          <p className="text-muted">Loading…</p>
        ) : (
          <ul className="divide-y divide-border rounded-md border border-border">
            {runs.map((run) => (
              <li key={run.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <span className="text-muted">
                  {formatDateTime(run.createdAt)} · {TRIGGER_LABELS[run.trigger]}
                </span>
                <span className="text-xs">
                  {run.status === "COMPLETED" && run.category
                    ? LEAD_CATEGORY_LABELS[run.category]
                    : run.status === "FAILED"
                      ? <span className="text-danger">Failed ({run.errorCode})</span>
                      : <span className="text-muted">In progress</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );
}
