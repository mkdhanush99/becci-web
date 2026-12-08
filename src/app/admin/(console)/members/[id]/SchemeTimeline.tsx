"use client";
// Searchable scheme activity timeline (admin member record). Rows are already limited and aggregated server-side.
import { useMemo, useState } from "react";

const LABEL: Record<string, string> = {
  view: "Saw in list", detail: "Opened details", eligibility: "Checked eligibility", bookmark: "Saved", unbookmark: "Removed from saved",
  share: "Shared", apply_click: "Clicked Apply", redirect: "Redirected to official site", revisit: "Came back to the scheme",
  submitted: "Confirmed application submitted", outcome: "Reported outcome",
};
export type TimelineRow = { id: number; scheme: string; type: string; source: string; device: string; meta: string; at: string };

export function SchemeTimeline({ rows }: { rows: TimelineRow[] }) {
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const shown = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return rows.filter((r) => (!type || r.type === type) && (!ql || `${r.scheme} ${LABEL[r.type] ?? r.type}`.toLowerCase().includes(ql)));
  }, [rows, q, type]);
  const fmt = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
  return (
    <div className="flex flex-col gap-3" data-scheme-timeline>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1"><span className="t-caption text-text-secondary">Search timeline</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Scheme or action" className="field t-body-s h-10 w-64 rounded-ds-sm border border-border-strong bg-bg-surface px-3" /></label>
        <label className="flex flex-col gap-1"><span className="t-caption text-text-secondary">Action</span>
          <select value={type} onChange={(e) => setType(e.target.value)} className="field t-body-s h-10 rounded-ds-sm border border-border-strong bg-bg-surface px-2">
            <option value="">All actions</option>{Object.entries(LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select></label>
        <p className="t-caption ml-auto text-text-tertiary" aria-live="polite">{shown.length} of {rows.length} events</p>
      </div>
      {shown.length ? (
        <ol className="relative flex flex-col border-l border-border-default pl-5">
          {shown.map((r) => (
            <li key={r.id} className="relative pb-4 last:pb-0" data-event={r.type}>
              <span aria-hidden className="absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-bg-surface" style={{ background: ["submitted", "outcome"].includes(r.type) ? "#B8893A" : "#2F6DB5" }} />
              <p className="t-body-s text-text-primary"><span className="font-medium">{LABEL[r.type] ?? r.type}{r.type === "outcome" && r.meta ? `: ${r.meta}` : ""}</span> · {r.scheme}</p>
              <p className="t-caption text-text-tertiary">{fmt(r.at)}{r.source ? ` · from ${r.source}` : ""}{r.device ? ` · ${r.device}` : ""}</p>
            </li>
          ))}
        </ol>
      ) : <p className="t-body-s text-text-secondary">No events match.</p>}
    </div>
  );
}
