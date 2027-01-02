"use client";
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Card, EmptyState, PageHeader, SelectField, StatusPill, TextField } from "@/design/ui";
import { Tabs, Toast } from "@/design/interactive";
import { when } from "@/lib/format";
import { OPP_CATEGORIES, type OppActivity, type OpportunityItem } from "@/lib/opportunities";
import { markOpportunityOpened, toggleSavedOpportunity } from "./actions";
import { applyHref, newEventId, trackScheme, useImpression } from "@/lib/scheme-track-client";

const MATCH_TONE = {
  strong: { label: "Strong potential match", tone: "success" as const },
  possible: { label: "Possible match", tone: "info" as const },
  not_eligible: { label: "Check eligibility", tone: "neutral" as const },
};

const CAT_LABEL: Record<string, string> = {
  scheme: "Scheme",
  tender: "Tender",
  funding: "Funding",
  training: "Training",
};

export function OpportunitiesClient({
  items, initialSaved, activity, initialCategory, initialTab,
}: {
  items: OpportunityItem[]; initialSaved: string[]; activity: OppActivity[];
  initialCategory: string; initialTab: "discover" | "saved" | "activity";
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"discover" | "saved" | "activity">(initialTab);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState(initialCategory);
  const [level, setLevel] = useState("");
  const [sort, setSort] = useState<"match" | "deadline" | "title">("match");
  const [saved, setSaved] = useState<string[]>(initialSaved);
  const [toast, setToast] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const filtered = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return items.filter((it) => {
      if (tab === "saved" && !saved.includes(it.id)) return false;
      if (tab === "discover" && it.category === "scheme") return false; // schemes are listed in Opportunities & Schemes
      if (cat && it.category !== cat) return false;
      if (level && it.level !== level && it.state !== level) return false;
      if (!ql) return true;
      return [it.title, it.provider, it.summary, ...it.eligibility].join(" ").toLowerCase().includes(ql);
    });
  }, [items, tab, saved, cat, level, q]);

  // Sorting only reorders what the filters returned; "match" keeps the server's match order.
  const shown = useMemo(() => {
    if (sort === "title") return [...filtered].sort((x, y) => x.title.localeCompare(y.title));
    if (sort === "deadline") return [...filtered].sort((x, y) => (x.deadline || "9999").localeCompare(y.deadline || "9999"));
    return filtered;
  }, [filtered, sort]);

  const toggleSave = (it: OpportunityItem) => start(async () => {
    const r = await toggleSavedOpportunity(it.id, it.title);
    if ("savedIds" in r && r.savedIds) setSaved(r.savedIds);
    setToast(r && "saved" in r && r.saved ? "Saved to your opportunities" : "Removed from saved");
    router.refresh();
  });

  const trackApply = (it: OpportunityItem, eventId: string) => {
    trackScheme({ schemeId: it.id, type: "apply_click", source: tab === "saved" ? "saved" : "list", eventId });
    start(async () => { await markOpportunityOpened(it.id, it.title); router.refresh(); });
  };

  return (
    <main className="flex w-full min-w-0 max-w-[1280px] flex-col gap-6 px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8">
      <PageHeader
        title="Opportunities"
        lead="Procurement tenders, finance programmes and workshops posted by BECCI. Government schemes are in Opportunities & Schemes."
      />

      <p className="t-body-s -mt-2 rounded-ds-md border border-border-default bg-bg-surface px-4 py-3 text-text-secondary" data-discover-link>
        Looking for government schemes or live tenders? <Link href="/discover?tab=schemes" className="t-label-m text-text-accent hover:underline">Open Opportunities &amp; Schemes</Link>
      </p>

      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "discover", label: `All opportunities (${items.filter((it) => it.category !== "scheme").length})` },
            { value: "saved", label: `Saved (${saved.length})` },
            { value: "activity", label: `My activity (${activity.length})` },
          ]}
        />
      </div>

      {tab !== "activity" && (
        <>
          <div className="grid gap-3 md:grid-cols-[1fr_200px_160px_170px]">
            <TextField id="opp-search" label="Search opportunities" filter placeholder="Name, ministry, benefit or eligibility"
              value={q} onChange={(e) => setQ(e.target.value)} />
            <SelectField id="opp-cat" label="Category" filter placeholder="All categories" options={OPP_CATEGORIES.filter((c) => c.value !== "scheme")}
              value={cat} onChange={(e) => setCat(e.target.value)} />
            <SelectField id="opp-level" label="Scope" filter placeholder="All scopes"
              options={[{ value: "Central", label: "Central" }, { value: "TS", label: "Telangana" }, { value: "AP", label: "Andhra Pradesh" }]}
              value={level} onChange={(e) => setLevel(e.target.value)} />
            <SelectField id="opp-sort" label="Sort by" filter options={[{ value: "match", label: "Best match" }, { value: "deadline", label: "Deadline, soonest" }, { value: "title", label: "Name, A to Z" }]}
              value={sort} onChange={(e) => setSort(e.target.value as "match" | "deadline" | "title")} />
          </div>

          {filtered.length === 0 ? (
            <Card>
              <EmptyState icon="briefcase" title={tab === "saved" ? "No saved opportunities yet" : "No matching opportunities"}>
                {tab === "saved" ? "Bookmark any tender, finance or training programme to review it later." : "Try clearing your search or category filter."}
              </EmptyState>
            </Card>
          ) : (
            <>
              <p className="t-body-s -mt-2 text-text-secondary" aria-live="polite">{shown.length} {shown.length === 1 ? "opportunity" : "opportunities"}</p>
              <ul className="divide-y divide-border-subtle overflow-hidden rounded-ds-lg border border-border-default bg-bg-surface">
                {shown.map((it) => (
                  <OppRow key={it.id} it={it} isSaved={saved.includes(it.id)} pending={pending} source={tab === "saved" ? "saved" : "list"} onSave={() => toggleSave(it)} onApply={(e) => trackApply(it, e)} />
                ))}
              </ul>
            </>
          )}
        </>
      )}

      {tab === "activity" && (
        <Card className="p-5">
          <h2 className="t-h3 mb-3 text-text-primary">Recent opportunity activity</h2>
          {activity.length === 0 ? (
            <p className="t-body-s text-text-secondary">Opportunities you save or open on the official portal appear here. Opening a portal is not an application.</p>
          ) : (
            <ul className="divide-y divide-border-subtle">
              {activity.map((a, i) => (
                <li key={`${a.id}-${i}`} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div>
                    <Link href={`/opportunities/${encodeURIComponent(a.id)}`} className="t-body-m-strong text-text-primary hover:text-text-accent hover:underline">
                      {a.title}
                    </Link>
                    <p className="t-caption text-text-tertiary">{when(a.at)}</p>
                  </div>
                  <StatusPill tone={a.action === "saved" ? "info" : "neutral"}>{a.action === "saved" ? "Saved" : "Opened official portal"}</StatusPill>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <Alert tone="info" title="Guidance and eligibility notice">
        BECCI provides scheme discovery and guidance only. We do not guarantee eligibility, government approval or financial assistance. Final decisions rest with the respective department or institution.
      </Alert>

      <Toast message={toast} onDone={() => setToast(null)} />
    </main>
  );
}

function OppRow({ it, isSaved, pending, source, onSave, onApply }: { it: OpportunityItem; isSaved: boolean; pending: boolean; source: string; onSave: () => void; onApply: (eventId: string) => void }) {
  const ref = useImpression<HTMLLIElement>(it.id, source);
  const [eventId, setEventId] = useState(newEventId);
  const m = it.matchLabel ? MATCH_TONE[it.matchLabel] : null;
  return (
    <li ref={ref} data-opp={it.id} className="grid gap-3 px-5 py-4 md:grid-cols-[minmax(0,1fr)_220px] md:gap-6">
      <div className="min-w-0">
        <h2 className="t-body-m-strong text-text-primary">
          <Link href={`/opportunities/${encodeURIComponent(it.id)}?src=${source}`} className="hover:text-text-accent hover:underline">{it.title}</Link>
        </h2>
        <p className="t-caption text-text-secondary">{CAT_LABEL[it.category] ?? it.category} · {it.provider} · {it.level}{it.state ? ` (${it.state})` : ""}</p>
        <p className="t-body-s mt-1 line-clamp-2 text-text-secondary">{it.summary}</p>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
          <Link href={`/opportunities/${encodeURIComponent(it.id)}?src=${source}`} className="t-label-m text-text-accent hover:underline">Details and eligibility</Link>
          <a href={applyHref(it.id, it.link, source, eventId)} target="_blank" rel="noreferrer" onClick={() => { onApply(eventId); setTimeout(() => setEventId(newEventId()), 0); }} data-apply className="t-label-m text-text-primary hover:text-text-accent hover:underline">Official website<span className="sr-only"> (opens in a new tab)</span></a>
        </div>
      </div>
      <div className="flex flex-row flex-wrap items-start gap-2 md:flex-col md:items-end">
        {m && <StatusPill tone={m.tone}>{m.label}</StatusPill>}
        {it.isSample && <StatusPill tone="warning">Sample data</StatusPill>}
        <p className="t-caption tabular-nums text-text-secondary">{it.deadline ? `Deadline ${it.deadline}` : "No deadline"}</p>
        <Button type="button" variant="secondary" aria-pressed={isSaved} className="!min-h-10 !px-3 md:ml-auto" disabled={pending} onClick={onSave}>
          {isSaved ? "Saved" : "Save"}
        </Button>
      </div>
    </li>
  );
}
