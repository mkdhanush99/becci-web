"use client";
// "Curating Opportunities for You". The indicator shows only while curation actually runs on the server.
import { useEffect, useState, useTransition } from "react";
import { Button, ButtonLink, EmptyState, Icon } from "@/design/ui";
import { runCuration, type ForYouItem } from "./actions";
import { RecordList, RecordRow } from "./shared";

const GROUPS: { key: string; title: string; pick: (x: ForYouItem) => boolean }[] = [
  { key: "tenders", title: "Recommended tenders", pick: (x) => x.row.kind === "tender" },
  { key: "procurement", title: "Government procurement that fits what you supply", pick: (x) => x.tags.includes("procurement") },
  { key: "schemes", title: "Relevant government schemes", pick: (x) => x.row.kind === "scheme" },
  { key: "business", title: "Business opportunities", pick: (x) => x.row.kind === "opportunity" },
  { key: "closing", title: "Closing soon", pick: (x) => x.tags.includes("closing-soon") },
  { key: "new", title: "New this week", pick: (x) => x.tags.includes("new") },
  { key: "capability", title: "Matching your products and services", pick: (x) => x.tags.includes("capability") },
  { key: "interests", title: "Based on your interests", pick: (x) => x.tags.includes("interest") },
];
const PER_GROUP = 5;

export function ForYou({ initial, used, empty, today, savedIds }: { initial: { items: ForYouItem[]; at: string } | null; used: string[]; empty: boolean; today: string; savedIds: string[] }) {
  const [data, setData] = useState(initial);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const saved = new Set(savedIds);

  const run = (fresh: boolean) => start(async () => {
    setError("");
    try { setData(await runCuration(fresh)); } catch { setError("We could not curate opportunities just now. Please try again."); }
  });
  // No cached result for this member: curate now (a real server operation, so the indicator is honest).
  useEffect(() => { if (!initial) run(false); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section aria-labelledby="fy-title" className="flex flex-col gap-6" data-for-you>
      <div className="flex flex-col gap-3 rounded-ds-lg border border-border-default bg-bg-surface p-5 sm:flex-row sm:items-start sm:justify-between sm:gap-8">
        <div className="flex min-w-0 max-w-[680px] flex-col gap-1.5">
          <h2 id="fy-title" className="reg-serif text-[22px] leading-tight text-text-primary">Curating Opportunities for You</h2>
          <p className="t-body-m text-text-secondary">We are identifying tenders, procurement opportunities and government schemes that may be relevant to your business, interests and eligibility.</p>
          {used.length > 0 && (
            <p className="t-body-s text-text-secondary"><span className="text-text-primary">Based on:</span> {used.join(" · ")}. <a href="/profile" className="text-text-accent hover:underline">Update your profile</a></p>
          )}
        </div>
        <div className="flex shrink-0 flex-col items-start gap-2 sm:items-end">
          <Button type="button" variant="secondary" iconLeft="refresh" className="!min-h-10" disabled={busy} onClick={() => run(true)}>Refresh</Button>
          {data && !busy && <span className="t-caption text-text-tertiary">Updated {new Date(data.at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</span>}
        </div>
      </div>

      <div aria-live="polite" className="min-h-0">
        {busy && (
          <p className="t-body-m flex items-center gap-3 text-text-primary" data-curating>
            <span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-border-default border-t-action-primary motion-reduce:animate-none" />
            Curating opportunities for you...
          </p>
        )}
        {error && !busy && <p className="t-body-m text-status-error">{error}</p>}
      </div>

      {data && !busy && (data.items.length === 0 ? (
        <div className="rounded-ds-lg border border-border-default">
          <EmptyState icon="search" title={empty ? "Tell us about your business to get recommendations" : "No strong matches right now"}
            action={<ButtonLink href={empty ? "/profile" : "/discover?tab=tenders"} variant="secondary">{empty ? "Complete your profile" : "Browse all tenders"}</ButtonLink>}>
            {empty ? "Add your business category, products or services and state. Curation uses only what you have shared."
              : "Nothing open matches your profile closely enough. New records arrive with every sync; you can also browse every tender and scheme."}
          </EmptyState>
        </div>
      ) : (
        GROUPS.map((g) => {
          const all = data.items.filter(g.pick);
          if (!all.length) return null;
          const shown = open[g.key] ? all.slice(0, 30) : all.slice(0, PER_GROUP);
          return (
            <section key={g.key} aria-labelledby={`g-${g.key}`} className="flex flex-col gap-2" data-group={g.key}>
              <div className="flex items-baseline justify-between gap-4">
                <h2 id={`g-${g.key}`} className="text-[16px] font-semibold leading-6 text-text-primary">{g.title} <span className="t-body-s tabular-nums text-text-tertiary">{all.length}</span></h2>
                {all.length > PER_GROUP && (
                  <button type="button" className="t-label-m inline-flex min-h-10 items-center gap-1 text-text-accent hover:underline" aria-expanded={!!open[g.key]} onClick={() => setOpen((o) => ({ ...o, [g.key]: !o[g.key] }))}>
                    {open[g.key] ? "Show fewer" : `Show ${Math.min(all.length, 30) - PER_GROUP} more`}<Icon name={open[g.key] ? "chevron-left" : "chevron-right"} size={14} />
                  </button>
                )}
              </div>
              <RecordList label={g.title}>
                {shown.map((x) => <RecordRow key={x.row.id} r={x.row} today={today} cls={x.cls} reason={x.reasons[0]} saved={saved.has(x.row.id)} from="for-you" />)}
              </RecordList>
            </section>
          );
        })
      ))}
    </section>
  );
}
