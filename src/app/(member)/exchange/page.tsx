// BECCI Opportunity Exchange (/exchange): discover member opportunities, saved items, my opportunities, my responses.
// Only published, unexpired opportunities appear in Discover; "Active members only" items appear only to active members.
import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { people } from "@/lib/people";
import { SECTORS } from "@/lib/org";
import { STATES } from "@/lib/gst";
import { day } from "@/lib/format";
import { istDate, mayAct } from "@/lib/growth-policy";
import { OPP_CATEGORIES, OPP_STATUS, OPP_TONE, SOURCE_LABEL, effectiveStatus } from "@/lib/exchange-opportunity";
import { PageHead, type Tab } from "@/design/page-head";
import { FilterBar, FilterSearch, FilterSelect } from "@/design/admin-list";
import { Alert, ButtonLink, Card, EmptyState, Icon, StatusPill, TrustNote } from "@/design/ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Opportunity Exchange" };

type TabKey = "discover" | "saved" | "mine" | "responses";
const RESP: Record<string, string> = { sent: "Sent", shortlisted: "Shortlisted", declined: "Declined", withdrawn: "Withdrawn" };

export default async function ExchangePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const me = await requireMember();
  const sp = await searchParams;
  const tab: TabKey = (["saved", "mine", "responses"] as const).find((t) => t === sp.tab) ?? "discover";
  const active = mayAct(me);
  const today = istDate();
  const q = (sp.q ?? "").trim().slice(0, 80), cat = sp.category && sp.category in OPP_CATEGORIES ? sp.category : "", st = sp.state ?? "", ind = sp.industry ?? "";

  const [savedRows, myResponses, mineCount] = await Promise.all([
    db.opportunitySave.findMany({ where: { memberId: me.id }, select: { opportunityId: true } }),
    db.opportunityResponse.findMany({ where: { memberId: me.id }, orderBy: { updatedAt: "desc" } }),
    db.opportunity.count({ where: { ownerId: me.id } }),
  ]);
  const savedIds = new Set(savedRows.map((s) => s.opportunityId));
  const respondedIds = new Set(myResponses.map((r) => r.opportunityId));
  const visible = active ? {} : { visibility: "members" };
  const where =
    tab === "discover" ? { status: { in: ["published", "responses"] }, closesOn: { gte: today }, ownerId: { not: me.id }, ...visible,
      ...(cat && { category: cat }), ...(st && { state: st }), ...(ind && { industry: ind }),
      ...(q && { OR: [{ title: { contains: q } }, { description: { contains: q } }, { capability: { contains: q } }, { organisation: { contains: q } }] }) }
    : tab === "saved" ? { id: { in: [...savedIds] } }
    : tab === "mine" ? { ownerId: me.id }
    : { id: { in: [...respondedIds] } };
  const rows = await db.opportunity.findMany({ where, orderBy: tab === "discover" ? { closesOn: "asc" } : { updatedAt: "desc" }, take: 60 });
  // Saved items that are no longer visible to this member are left out.
  const list = tab === "saved" ? rows.filter((o) => ["published", "responses", "closed", "expired"].includes(o.status) && (o.visibility === "members" || active)) : rows;
  const counts = tab === "mine" ? Object.fromEntries((await db.opportunityResponse.groupBy({ by: ["opportunityId"], where: { opportunityId: { in: list.map((o) => o.id) }, status: { not: "withdrawn" } }, _count: true })).map((g) => [g.opportunityId, g._count])) : {};
  const who = await people(list.map((o) => o.ownerId));
  const respBy = new Map(myResponses.map((r) => [r.opportunityId, r]));

  const tabs: Tab[] = [
    { key: "discover", label: "Discover", href: "/exchange", icon: "search" },
    { key: "saved", label: "Saved", href: "/exchange?tab=saved", icon: "star", count: savedIds.size },
    { key: "mine", label: "My opportunities", href: "/exchange?tab=mine", icon: "briefcase", count: mineCount },
    { key: "responses", label: "My responses", href: "/exchange?tab=responses", icon: "message", count: myResponses.length },
  ];

  return (
    <main className="flex w-full min-w-0 max-w-[1200px] flex-col gap-8 px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8" data-exchange={tab}>
      <PageHead crumbs={[{ label: "Grow your business" }, { label: "Opportunity Exchange" }]} title="Opportunity Exchange"
        description="Business opportunities published by BECCI members: dealerships, supply and buying needs, partnerships, tenders and more. Each one is checked by BECCI before it is published."
        actions={active ? <ButtonLink href="/exchange/new" iconLeft="plus">Publish an opportunity</ButtonLink> : undefined} tabs={tabs} active={tab} />

      {!active && <Alert tone="info" title="Browsing only">You can browse opportunities. Publishing, responding and contacting owners are open to active BECCI members.</Alert>}

      {tab === "discover" && (
        <FilterBar action="/exchange">
          <FilterSearch value={q} placeholder="Search title, capability or business" label="Search opportunities" />
          <FilterSelect name="category" value={cat} label="Category" options={Object.entries(OPP_CATEGORIES)} />
          <FilterSelect name="state" value={st} label="State" options={STATES.map(([, n]) => [n, n])} />
          <FilterSelect name="industry" value={ind} label="Industry" options={SECTORS.map((s) => [s, s])} />
        </FilterBar>
      )}

      {list.length === 0 ? (
        <Card className="p-2">
          {tab === "discover" ? <EmptyState icon="search" title={q || cat || st || ind ? "No opportunities match these filters" : "No published opportunities yet"} action={active ? <ButtonLink href="/exchange/new" variant="secondary">Publish the first one</ButtonLink> : undefined}>{q || cat || st || ind ? "Try fewer filters." : "When members publish opportunities and BECCI approves them, they appear here."}</EmptyState>
            : tab === "saved" ? <EmptyState icon="star" title="Nothing saved yet">Save opportunities from Discover to come back to them.</EmptyState>
            : tab === "mine" ? <EmptyState icon="briefcase" title="You have not published an opportunity" action={active ? <ButtonLink href="/exchange/new" variant="secondary">Publish an opportunity</ButtonLink> : undefined}>Share a dealership, supply need, partnership or tender with BECCI members.</EmptyState>
            : <EmptyState icon="message" title="No responses yet">Opportunities you express interest in or send a proposal to appear here.</EmptyState>}
        </Card>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2" data-opp-list>
          {list.map((o) => {
            const s = effectiveStatus(o, today);
            const r = respBy.get(o.id);
            return (
              <li key={o.id}>
                <Link href={`/exchange/${o.id}`} className="card-ds ds-motion group flex h-full flex-col gap-3 rounded-ds-lg border border-border-default bg-bg-surface p-5 hover:-translate-y-0.5 hover:border-border-strong" data-opp={o.ref}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="t-label-s rounded-ds-sm bg-bg-accent-soft px-2 py-[2px] text-text-accent">{OPP_CATEGORIES[o.category as keyof typeof OPP_CATEGORIES] ?? o.category}</span>
                    <span className="t-caption text-text-secondary">{SOURCE_LABEL(o)}</span>
                    {tab !== "discover" && <StatusPill tone={OPP_TONE[s]}>{OPP_STATUS[s]}</StatusPill>}
                    {savedIds.has(o.id) && tab === "discover" && <span className="t-caption inline-flex items-center gap-1 text-text-secondary"><Icon name="star" size={14} />Saved</span>}
                  </div>
                  <h2 className="t-h4 text-text-primary group-hover:text-text-accent">{o.title}</h2>
                  <p className="t-body-s line-clamp-2 text-text-secondary">{o.description}</p>
                  <dl className="t-caption mt-auto grid grid-cols-2 gap-x-4 gap-y-1 text-text-secondary">
                    <div><dt className="sr-only">Business</dt><dd className="truncate">{o.organisation || who[o.ownerId]?.business || "—"}</dd></div>
                    <div><dt className="sr-only">Location</dt><dd className="truncate">{[o.district, o.state].filter(Boolean).join(", ")}</dd></div>
                    <div><dt className="sr-only">Industry</dt><dd className="truncate">{o.industry}</dd></div>
                    <div><dt className="sr-only">Closes</dt><dd>Closes {day(o.closesOn)}</dd></div>
                  </dl>
                  {tab === "mine" && <p className="t-label-s text-text-primary">{counts[o.id] ?? 0} response{counts[o.id] === 1 ? "" : "s"} · {o.ref}</p>}
                  {r && tab === "responses" && <p className="t-label-s text-text-primary">Your {r.kind === "proposal" ? "proposal" : "interest"}: {RESP[r.status] ?? r.status}</p>}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <TrustNote>BECCI checks opportunities before publication but does not endorse, guarantee or verify them unless marked “Officially verified”. Agree terms directly and do your own checks.</TrustNote>
    </main>
  );
}
