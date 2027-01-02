// Shared display pieces for BECCI Opportunities & Schemes (/discover). Server-safe (no hooks).
import Link from "next/link";
import { displayTitle } from "@/lib/engine/title";
import { daysUntil, isClosed, CLASS_LABEL, type Classification } from "@/lib/engine/curate";
import type { ListRow } from "@/lib/engine/discover";
import { day } from "@/lib/format";
import { Icon, StatusPill, cx } from "@/design/ui";
import { LinkPending } from "@/design/register-client";

export const KIND_LABEL: Record<string, string> = { tender: "Tender", opportunity: "Business opportunity", scheme: "Government scheme" };
export const CLASS_TONE: Record<Classification, "success" | "info" | "warning" | "neutral"> = { strong: "success", potential: "info", review: "warning", unknown: "neutral" };

export const titleOf = (r: { title: string; department: string; authority: string }) => displayTitle(r.title, r.department, r.authority);

/** Plain status from the Engine status and the deadline. Never claims more than the data says. */
export function statusOf(r: { deadline: string; status: string; kind: string }, today: string): { label: string; tone: "success" | "warning" | "neutral" | "error" | "info" } {
  if (r.status === "cancelled") return { label: "Cancelled", tone: "error" };
  if (isClosed(r, today)) return { label: r.kind === "scheme" ? "Closed or expired" : "Closed", tone: "neutral" };
  if (r.status === "upcoming") return { label: "Upcoming", tone: "info" };
  const d = daysUntil(r.deadline, today);
  if (d !== null && d <= 7) return { label: d === 0 ? "Closes today" : d === 1 ? "Closes tomorrow" : `${d} days left`, tone: "warning" };
  if (!r.deadline) return { label: r.kind === "scheme" ? "Ongoing or not stated" : "Deadline not published", tone: "neutral" };
  return { label: "Open", tone: "success" };
}

export function RecordRow({ r, today, saved, cls, reason, from }: { r: ListRow; today: string; saved?: boolean; cls?: Classification; reason?: string; from?: string }) {
  const s = statusOf(r, today);
  const place = r.state || (r.kind === "scheme" ? "Central / all India" : "National");
  const org = r.department || r.authority || r.source;
  return (
    <li>
      <Link href={`/discover/${encodeURIComponent(r.id)}${from ? `?from=${from}` : ""}`} data-record={r.id} data-kind={r.kind}
        className="reg-row group relative grid grid-cols-1 gap-x-8 gap-y-2 px-1 py-4 sm:px-3 md:grid-cols-[minmax(0,1fr)_200px]">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="t-label-s flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-text-accent">{KIND_LABEL[r.kind] ?? r.kind}{r.procurement ? ` · ${r.procurement}` : r.kind === "scheme" && r.category ? ` · ${r.category}` : ""}</span>
            <span aria-hidden className="text-border-strong">·</span>
            <span className="text-text-secondary">{place}</span>
            {saved && <span className="inline-flex items-center gap-1 text-text-secondary"><Icon name="star" size={13} />Saved</span>}
            {r.missingSince && <span className="text-status-warning">No longer listed by the source</span>}
          </div>
          <h3 className="text-[16px] font-semibold leading-6 text-text-primary group-hover:text-text-accent">{titleOf(r)}</h3>
          {reason ? <p className="t-body-s line-clamp-2 text-text-primary">{reason}</p> : r.summary && <p className="t-body-s line-clamp-1 text-text-secondary">{r.summary}</p>}
          {org && <p className="t-body-s line-clamp-1 text-text-secondary">{org}{r.refNo ? ` · Ref ${r.refNo}` : ""}</p>}
        </div>
        <div className="flex flex-row flex-wrap items-center gap-x-3 gap-y-1 md:flex-col md:items-end md:justify-center md:text-right">
          {cls && <StatusPill tone={CLASS_TONE[cls]}>{CLASS_LABEL[cls]}</StatusPill>}
          <span className="t-body-s tabular-nums text-text-primary">{r.deadline ? `Closes ${day(r.deadline)}` : "No published deadline"}</span>
          <span className={cx("t-label-s", s.tone === "warning" ? "text-status-warning" : s.tone === "error" ? "text-status-error" : "text-text-secondary")}>{s.label}</span>
        </div>
        <LinkPending />
      </Link>
    </li>
  );
}

export function RecordList({ children, label }: { children: React.ReactNode; label?: string }) {
  return <ul role="list" aria-label={label} className="divide-y divide-border-default border-y border-border-default" data-record-list>{children}</ul>;
}

export const DISCLAIMER = "BECCI shows tenders, procurement opportunities and schemes collected from official and public sources. Relevance is a guide, not a decision on eligibility. Always confirm eligibility, documents and deadlines on the official source before applying.";
