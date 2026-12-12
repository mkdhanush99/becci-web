// BECCI Opportunities & Schemes (/discover): one place for tenders, government procurement, business opportunities
// and government schemes from the BECCI Engine, with member-specific curation. Reads only the portal's own copy.
import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { browse, curatedCached, curationProfile, dataFreshness, facets, parseFilters, PER_PAGE, recentlyViewed, TABS, type TabKey } from "@/lib/engine/discover";
import { when } from "@/lib/format";
import { PageHead, type Tab } from "@/design/page-head";
import { FilterView, type FilterDef } from "@/design/register-client";
import { Pager } from "@/design/admin-list";
import { ButtonLink, EmptyState, TrustNote } from "@/design/ui";
import { ForYou } from "./ForYou";
import { DeleteSearch, SaveSearch } from "./SaveSearch";
import { DISCLAIMER, RecordList, RecordRow } from "./shared";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Opportunities & Schemes" };

const STATUS_OPTS: [string, string][] = [["open", "Open"], ["closing", "Closing in 7 days"], ["closed", "Closed or expired"], ["all", "Any status"]];
const DUE_OPTS: [string, string][] = [["7", "Next 7 days"], ["30", "Next 30 days"], ["90", "Next 90 days"]];
const LEAD: Partial<Record<TabKey, string>> = {
  tenders: "Every tender BECCI has collected, newest deadlines first.",
  procurement: "Tenders published by government buyers and public procurement portals.",
  telangana: "Tenders from buyers in Telangana.",
  andhra: "Tenders from buyers in Andhra Pradesh.",
  central: "Tenders open to suppliers across India.",
  business: "Funding calls and other business opportunities.",
  schemes: "Central and state government schemes for entrepreneurs and MSMEs.",
  saved: "Records and searches you saved.",
};

export default async function DiscoverPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requireMember();
  const sp = await searchParams;
  const tab: TabKey = TABS.find((t) => t.key === sp.tab)?.key ?? "for-you";
  const f = parseFilters(sp);
  const [savedRows, fresh, total] = await Promise.all([
    db.engineInteraction.findMany({ where: { memberId: me.id, saved: true }, select: { recordId: true } }),
    dataFreshness(),
    db.engineRecord.count({ where: { hidden: false } }),
  ]);
  const savedIds = savedRows.map((s) => s.recordId);
  const tabs: Tab[] = TABS.map((t) => ({ key: t.key, label: t.label, href: t.key === "for-you" ? "/discover" : `/discover?tab=${t.key}`, count: t.key === "saved" ? savedIds.length : undefined }));
  const meta = <span className="t-caption text-text-tertiary">{total ? `${total.toLocaleString("en-IN")} records` : "No records yet"}{fresh.lastSync ? ` · Last updated ${when(fresh.lastSync)}` : ""}</span>;

  const head = <PageHead title="Opportunities & Schemes" description="Tenders, government procurement, business opportunities and schemes in one place, with recommendations for your business." tabs={tabs} active={tab} meta={meta} />;

  if (total === 0) {
    return (
      <main className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8">
        {head}
        <div className="rounded-ds-lg border border-border-default"><EmptyState icon="database" title="Opportunities are being prepared">BECCI has not imported any records yet. This page fills automatically after the first sync.</EmptyState></div>
      </main>
    );
  }

  if (tab === "for-you") {
    const [p, cached, recent] = await Promise.all([curationProfile(me.id), curatedCached(me.id), recentlyViewed(me.id, 5)]);
    const { istDate } = await import("@/lib/growth-policy");
    const today = istDate();
    return (
      <main className="mx-auto flex w-full max-w-[1200px] flex-col gap-8 px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8">
        {head}
        <ForYou initial={cached ? { items: cached.items.slice(0, 120).map(({ row, score, cls, reasons, tags }) => ({ row, score, cls, reasons, tags })), at: cached.cachedAt.toISOString() } : null}
          used={p.used} empty={p.empty} today={today} savedIds={savedIds} />
        {recent.length > 0 && (
          <section aria-labelledby="recent" className="flex flex-col gap-2">
            <h2 id="recent" className="text-[16px] font-semibold leading-6 text-text-primary">Recently viewed</h2>
            <RecordList label="Recently viewed">{recent.map((r) => <RecordRow key={r.id} r={r} today={today} saved={savedIds.includes(r.id)} />)}</RecordList>
          </section>
        )}
        <TrustNote>{DISCLAIMER}</TrustNote>
      </main>
    );
  }

  const [{ total: n, rows, today }, fx, searches] = await Promise.all([
    browse(tab, tab === "saved" ? { ...f, status: "all" } : f, me.id),
    facets(tab),
    tab === "saved" ? db.engineSavedSearch.findMany({ where: { memberId: me.id }, orderBy: { createdAt: "desc" } }) : Promise.resolve([]),
  ]);
  const isScheme = tab === "schemes", isTender = !isScheme && tab !== "business" && tab !== "saved";
  const filters: FilterDef[] = [
    { name: "status", label: "Status", value: f.status === "open" ? "" : f.status, options: STATUS_OPTS.filter(([v]) => v !== "open") },
    ...(tab === "telangana" || tab === "andhra" || tab === "central" ? [] : [{ name: "state", label: "State", value: f.state, options: fx.states }]),
    ...(isTender ? [{ name: "type", label: "Procurement type", value: f.type, options: fx.types }, { name: "due", label: "Deadline", value: f.due, options: DUE_OPTS }] : []),
    { name: "authority", label: isScheme ? "Ministry" : "Buyer or authority", value: f.authority, options: fx.authorities },
    ...(fx.industries.length ? [{ name: "industry", label: isScheme ? "Business type" : "Sector", value: f.industry, options: fx.industries }] : []),
    ...(isScheme && fx.scats.length ? [{ name: "scat", label: "Category", value: f.scat, options: fx.scats }] : []),
    ...(fx.sources.length > 1 ? [{ name: "source", label: "Source", value: f.source, options: fx.sources }] : []),
  ].filter((x) => x.options.length > 0 || x.value);
  const qs = new URLSearchParams(Object.entries({ tab, q: f.q, state: f.state, authority: f.authority, industry: f.industry, type: f.type, source: f.source, scat: f.scat, due: f.due, status: f.status === "open" ? "" : f.status }).filter(([, v]) => v) as [string, string][]);
  const pages = Math.max(1, Math.ceil(n / PER_PAGE));
  const filtered = !!(f.q || f.state || f.authority || f.industry || f.type || f.source || f.scat || f.due || f.status !== "open");
  const label = TABS.find((t) => t.key === tab)!.label;
  const unit = isScheme ? (n === 1 ? "scheme" : "schemes") : tab === "business" ? (n === 1 ? "opportunity" : "opportunities") : tab === "saved" ? (n === 1 ? "saved record" : "saved records") : n === 1 ? "tender" : "tenders";

  return (
    <main className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8">
      {head}
      {LEAD[tab] && <p className="t-body-m -mt-2 text-text-secondary">{LEAD[tab]}</p>}

      {tab === "saved" && searches.length > 0 && (
        <section aria-labelledby="ss" className="flex flex-col gap-2" data-saved-searches>
          <h2 id="ss" className="text-[16px] font-semibold leading-6 text-text-primary">Saved searches</h2>
          <ul role="list" className="divide-y divide-border-default border-y border-border-default">
            {searches.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-1 py-2 sm:px-3">
                <Link href={`/discover?${s.query}`} className="t-body-m-strong text-text-primary hover:text-text-accent hover:underline">{s.name}</Link>
                <span className="flex items-center gap-4"><span className="t-caption text-text-tertiary">{s.notify ? "Notifications on" : "No notifications"}</span><DeleteSearch id={s.id} /></span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <FilterView base="/discover" preserve={{ tab }} label={`Filter ${label}`}
        search={{ value: f.q, placeholder: isScheme ? "Scheme, ministry or benefit" : "Item, buyer, reference or keyword", label: `Search ${label}` }}
        filters={filters}
        summary={<span className="flex flex-wrap items-center justify-between gap-3"><span aria-live="polite" className="tabular-nums">{n.toLocaleString("en-IN")} {unit}{filtered ? " match your filters" : ""}</span>{tab !== "saved" && filtered && <SaveSearch query={qs.toString()} suggested={[f.q, f.state, f.type, label].filter(Boolean).join(" · ").slice(0, 60)} />}</span>}>
        {rows.length === 0 ? (
          <div className="rounded-ds-lg border border-border-default">
            {tab === "saved"
              ? <EmptyState icon="star" title="Nothing saved yet" action={<ButtonLink href="/discover" variant="secondary">See recommendations</ButtonLink>}>Save tenders and schemes to keep them here and set deadline reminders.</EmptyState>
              : <EmptyState icon="search" title={filtered ? "Nothing matches these filters" : `No ${unit} available right now`}>{filtered ? "Try removing a filter or using a shorter search." : "New records appear here after each sync from official sources."}</EmptyState>}
          </div>
        ) : (
          <>
            <RecordList label={label}>{rows.map((r) => <RecordRow key={r.id} r={r} today={today} saved={savedIds.includes(r.id)} from={tab} />)}</RecordList>
            <Pager page={f.page} pages={pages} per={PER_PAGE} total={n} href={(p) => { const q = new URLSearchParams(qs); q.set("page", String(p)); return `/discover?${q}`; }} />
          </>
        )}
      </FilterView>
      <TrustNote>{DISCLAIMER}</TrustNote>
    </main>
  );
}
