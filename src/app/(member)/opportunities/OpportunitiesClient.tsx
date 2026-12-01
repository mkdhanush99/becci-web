"use client";
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Card, EmptyState, PageHeader, SelectField, StatusPill, TextField } from "@/design/ui";
import { Tabs, Toast } from "@/design/interactive";
import { OPP_CATEGORIES, type OppActivity, type OpportunityItem } from "@/lib/opportunities";
import { markOpportunityApplied, toggleSavedOpportunity } from "./actions";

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
  const [saved, setSaved] = useState<string[]>(initialSaved);
  const [toast, setToast] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const filtered = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return items.filter((it) => {
      if (tab === "saved" && !saved.includes(it.id)) return false;
      if (cat && it.category !== cat) return false;
      if (level && it.level !== level && it.state !== level) return false;
      if (!ql) return true;
      return [it.title, it.provider, it.summary, ...it.eligibility].join(" ").toLowerCase().includes(ql);
    });
  }, [items, tab, saved, cat, level, q]);

  const toggleSave = (it: OpportunityItem) => start(async () => {
    const r = await toggleSavedOpportunity(it.id, it.title);
    if ("savedIds" in r && r.savedIds) setSaved(r.savedIds);
    setToast(r && "saved" in r && r.saved ? "Saved to your opportunities" : "Removed from saved");
    router.refresh();
  });

  const trackApply = (it: OpportunityItem) => start(async () => {
    await markOpportunityApplied(it.id, it.title);
    setToast("Recorded in your opportunity activity");
    router.refresh();
  });

  return (
    <main className="flex w-full min-w-0 max-w-[1160px] flex-col gap-6 px-4 pb-16 pt-6 lg:px-12 lg:pt-8">
      <PageHeader
        overline="BECCI Opportunity Engine"
        title="Schemes, tenders, funding & training"
        lead="Discover government schemes matched to your profile, procurement tenders, finance programmes and workshops."
      />

      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "discover", label: `All opportunities (${items.length})` },
            { value: "saved", label: `Saved (${saved.length})` },
            { value: "activity", label: `My activity (${activity.length})` },
          ]}
        />
      </div>

      {tab !== "activity" && (
        <>
          <div className="grid gap-3 md:grid-cols-[1fr_240px_180px]">
            <TextField id="opp-search" label="Search opportunities" required={false} placeholder="Name, ministry, benefit or eligibility"
              value={q} onChange={(e) => setQ(e.target.value)} />
            <SelectField id="opp-cat" label="Category" required={false} placeholder="All categories" options={OPP_CATEGORIES}
              value={cat} onChange={(e) => setCat(e.target.value)} />
            <SelectField id="opp-level" label="Scope" required={false} placeholder="All scopes"
              options={[{ value: "Central", label: "Central" }, { value: "TS", label: "Telangana" }, { value: "AP", label: "Andhra Pradesh" }]}
              value={level} onChange={(e) => setLevel(e.target.value)} />
          </div>

          {filtered.length === 0 ? (
            <Card>
              <EmptyState icon="briefcase" title={tab === "saved" ? "No saved opportunities yet" : "No matching opportunities"}>
                {tab === "saved" ? "Bookmark any scheme, tender or training programme to review it later." : "Try clearing your search or category filter."}
              </EmptyState>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {filtered.map((it) => {
                const isSaved = saved.includes(it.id);
                const m = it.matchLabel ? MATCH_TONE[it.matchLabel] : null;
                return (
                  <Card key={it.id} as="article" className="flex flex-col gap-3 p-5">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusPill tone="info">{CAT_LABEL[it.category] ?? it.category}</StatusPill>
                      {m && <StatusPill tone={m.tone}>{m.label}</StatusPill>}
                      {it.isSample && <StatusPill tone="warning">Sample data</StatusPill>}
                      {it.deadline && <span className="t-caption ml-auto text-text-secondary">Deadline: {it.deadline}</span>}
                    </div>
                    <div>
                      <h2 className="t-h4 text-text-primary">
                        <Link href={`/opportunities/${encodeURIComponent(it.id)}`} className="hover:text-text-accent hover:underline">
                          {it.title}
                        </Link>
                      </h2>
                      <p className="t-caption text-text-secondary">{it.provider} · {it.level}{it.state ? ` (${it.state})` : ""}</p>
                    </div>
                    <p className="t-body-s text-text-secondary">{it.summary}</p>
                    {it.eligibility.length > 0 && (
                      <ul className="t-caption list-disc pl-4 text-text-secondary">
                        {it.eligibility.slice(0, 2).map((e) => <li key={e}>{e}</li>)}
                      </ul>
                    )}
                    <div className="mt-auto flex flex-wrap items-center gap-3 border-t border-border-subtle pt-3">
                      <Link href={`/opportunities/${encodeURIComponent(it.id)}`} className="t-label-m text-text-accent hover:underline">
                        View details
                      </Link>
                      <a href={it.link} target="_blank" rel="noreferrer" onClick={() => trackApply(it)}
                        className="t-label-m text-text-primary hover:text-text-accent hover:underline">
                        Official link ↗
                      </a>
                      <Button type="button" variant="secondary" className="ml-auto !min-h-10 !px-3" disabled={pending} onClick={() => toggleSave(it)}>
                        {isSaved ? "Saved" : "Save"}
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}

      {tab === "activity" && (
        <Card className="p-5">
          <h2 className="t-h3 mb-3 text-text-primary">Recent opportunity activity</h2>
          {activity.length === 0 ? (
            <p className="t-body-s text-text-secondary">Opportunities you save or open to apply will appear here.</p>
          ) : (
            <ul className="divide-y divide-border-subtle">
              {activity.map((a, i) => (
                <li key={`${a.id}-${i}`} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div>
                    <Link href={`/opportunities/${encodeURIComponent(a.id)}`} className="t-body-m-strong text-text-primary hover:text-text-accent hover:underline">
                      {a.title}
                    </Link>
                    <p className="t-caption text-text-tertiary">{new Date(a.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</p>
                  </div>
                  <StatusPill tone={a.action === "applied" ? "success" : "info"}>{a.action === "applied" ? "Opened application" : "Saved"}</StatusPill>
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
