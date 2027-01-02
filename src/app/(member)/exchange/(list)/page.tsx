// BECCI Opportunity Exchange (/exchange): discover member opportunities, saved items, my opportunities, my responses.
// Only published, unexpired opportunities appear in Discover; "Active members only" items appear only to active members.
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { people } from "@/lib/people";
import { SECTORS } from "@/lib/org";
import { STATES } from "@/lib/gst";
import { day } from "@/lib/format";
import { istDate, mayAct } from "@/lib/growth-policy";
import { OPP_CATEGORIES, OPP_STATUS, OPP_TONE, SOURCE_LABEL, effectiveStatus } from "@/lib/exchange-opportunity";
import { PageHead, type Tab } from "@/design/page-head";
import { FilterView, PreviewRow } from "@/design/register-client";
import { VerifiedTag } from "@/design/register";
import { Alert, ButtonLink, EmptyState, Icon, StatusPill, TrustNote, cx } from "@/design/ui";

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

  const filtered = !!(q || cat || st || ind);
  const daysLeft = (closes: string) => Math.round((Date.parse(`${closes}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  const closing = (closes: string) => { const n = daysLeft(closes); return n < 0 ? "Closed" : n === 0 ? "Closes today" : n === 1 ? "Closes tomorrow" : n <= 14 ? `${n} days left` : null; };
  const summary = tab === "discover"
    ? `${list.length === 60 ? "60+" : list.length} open opportunit${list.length === 1 ? "y" : "ies"}${filtered ? " match your filters" : ""}${active ? "" : " · browsing only"}`
    : undefined;

  const results = list.length === 0 ? (
    <div className="rounded-[10px] border border-border-default">
      {tab === "discover" ? <EmptyState icon="search" title={filtered ? "No opportunities match these filters" : "No published opportunities yet"} action={active ? <ButtonLink href="/exchange/new" variant="secondary">Publish the first one</ButtonLink> : undefined}>{filtered ? "Try removing a filter, or search for a capability instead of a name." : "When members publish opportunities and BECCI approves them, they appear here."}</EmptyState>
        : tab === "saved" ? <EmptyState icon="star" title="Nothing saved yet" action={<ButtonLink href="/exchange" variant="secondary">Browse opportunities</ButtonLink>}>Save opportunities from Discover to come back to them.</EmptyState>
        : tab === "mine" ? <EmptyState icon="briefcase" title="You have not published an opportunity" action={active ? <ButtonLink href="/exchange/new" variant="secondary">Publish an opportunity</ButtonLink> : undefined}>Share a dealership, supply need, partnership or tender with BECCI members.</EmptyState>
        : <EmptyState icon="message" title="No responses yet" action={<ButtonLink href="/exchange" variant="secondary">Browse opportunities</ButtonLink>}>Opportunities you express interest in or send a proposal to appear here.</EmptyState>}
    </div>
  ) : (
    <ul role="list" className="divide-y divide-border-default border-y border-border-default" data-opp-list>
      {list.map((o) => {
        const s = effectiveStatus(o, today);
        const r = respBy.get(o.id);
        const catLabel = OPP_CATEGORIES[o.category as keyof typeof OPP_CATEGORIES] ?? o.category;
        const biz = o.organisation || who[o.ownerId]?.business || "";
        const place = [o.district, o.state].filter(Boolean).join(", ");
        const soon = closing(o.closesOn);
        return (
          <li key={o.id}>
            <PreviewRow href={`/exchange/${o.id}`} data-opp={o.ref} className="reg-row group grid grid-cols-1 gap-x-8 gap-y-2 px-1 py-4 sm:px-3 md:grid-cols-[minmax(0,1fr)_200px]"
              title={o.title} description={catLabel}
              footer={<><ButtonLink href={`/exchange/${o.id}`} iconLeft={tab === "discover" && active && !r ? "message" : undefined}>{tab === "mine" ? "Manage opportunity" : tab === "discover" && active && !r ? "Open and respond" : "Open opportunity"}</ButtonLink><span className="t-caption text-text-secondary">{o.ref}</span></>}
              preview={
                <div className="flex flex-col gap-5">
                  <div className="flex flex-wrap items-center gap-2">
                    {o.officialVerified ? <VerifiedTag verified>Officially verified</VerifiedTag> : <span className="t-label-s text-text-secondary">{SOURCE_LABEL(o)}</span>}
                    {tab !== "discover" && <StatusPill tone={OPP_TONE[s]}>{OPP_STATUS[s]}</StatusPill>}
                    {r && <StatusPill tone="info">Your {r.kind === "proposal" ? "proposal" : "interest"}: {RESP[r.status] ?? r.status}</StatusPill>}
                  </div>
                  <p className="t-body-m whitespace-pre-line text-text-primary">{o.description}</p>
                  <dl className="divide-y divide-border-subtle border-y border-border-default">
                    {([["Business", biz || "—"], ["Location", [o.location, place].filter(Boolean).join(" · ") || "—"], ["Industry", o.industry], ["Capability sought", o.capability], ["Quantity or value", o.estimate], ["Eligibility", o.eligibility], ["Closes", `${day(o.closesOn)}${soon ? ` · ${soon}` : ""}`]] as [string, string][]).filter(([, v]) => v).map(([k, v]) => (
                      <div key={k} className="grid grid-cols-[150px_minmax(0,1fr)] gap-4 py-2.5"><dt className="t-body-s text-text-secondary">{k}</dt><dd className="t-body-s text-text-primary">{v}</dd></div>
                    ))}
                  </dl>
                  {tab === "mine" && <p className="t-body-s text-text-primary">{counts[o.id] ?? 0} response{counts[o.id] === 1 ? "" : "s"} so far.</p>}
                </div>
              }>
              <div className="flex min-w-0 flex-col gap-1">
                <div className="t-label-s flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-text-accent">{catLabel}</span>
                  <span aria-hidden className="text-border-strong">·</span>
                  {o.officialVerified ? <VerifiedTag verified>Officially verified</VerifiedTag> : <span className="text-text-secondary">{SOURCE_LABEL(o)}</span>}
                  {savedIds.has(o.id) && tab === "discover" && <span className="inline-flex items-center gap-1 text-text-secondary"><Icon name="star" size={13} />Saved</span>}
                </div>
                <h2 className="text-[16px] font-semibold leading-6 text-text-primary group-hover:text-text-accent">{o.title}</h2>
                <p className="t-body-s line-clamp-1 text-text-secondary">{o.description}</p>
                <p className="t-body-s flex flex-wrap gap-x-2 text-text-secondary">{[biz, place, o.industry].filter(Boolean).map((x, i, all) => <span key={i} className="inline-flex gap-2">{x}{i < all.length - 1 && <span aria-hidden className="text-border-strong">·</span>}</span>)}</p>
              </div>
              <div className="flex flex-row flex-wrap items-center gap-x-3 gap-y-1 md:flex-col md:items-end md:justify-center md:text-right">
                {tab !== "discover" && <StatusPill tone={OPP_TONE[s]}>{OPP_STATUS[s]}</StatusPill>}
                <span className="t-body-s tabular-nums text-text-primary">Closes {day(o.closesOn)}</span>
                {soon && s !== "closed" && s !== "expired" && <span className={cx("t-label-s", daysLeft(o.closesOn) <= 3 ? "text-status-warning" : "text-text-secondary")}>{soon}</span>}
                {o.estimate && <span className="t-label-s text-text-secondary">{o.estimate}</span>}
                {tab === "mine" && <span className="t-label-s text-text-primary">{counts[o.id] ?? 0} response{counts[o.id] === 1 ? "" : "s"} · {o.ref}</span>}
                {r && tab === "responses" && <span className="t-label-s text-text-primary">Your {r.kind === "proposal" ? "proposal" : "interest"}: {RESP[r.status] ?? r.status}</span>}
              </div>
            </PreviewRow>
          </li>
        );
      })}
    </ul>
  );

  return (
    <main className="flex w-full min-w-0 max-w-[1200px] flex-col gap-6 px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8" data-exchange={tab}>
      <PageHead crumbs={[{ label: "Grow" }, { label: "Opportunity Exchange" }]} title="Opportunity Exchange"
        description="Dealerships, supply and buying needs, partnerships and tenders from BECCI members. BECCI checks each one before it is published."
        actions={active ? <ButtonLink href="/exchange/new" iconLeft="plus">Publish an opportunity</ButtonLink> : undefined} tabs={tabs} active={tab} />

      {!active && <Alert tone="info" title="Browsing only">You can browse opportunities. Publishing, responding and contacting owners are open to active BECCI members.</Alert>}

      {tab === "discover" ? (
        <FilterView base="/exchange" label="Filter opportunities" summary={summary}
          search={{ value: q, placeholder: "Search title, capability or business", label: "Search opportunities" }}
          filters={[
            { name: "category", label: "Category", value: cat, options: Object.entries(OPP_CATEGORIES) },
            { name: "state", label: "State", value: st, options: STATES.map(([, n]) => [n, n] as [string, string]) },
            { name: "industry", label: "Industry", value: ind, options: SECTORS.map((x) => [x, x] as [string, string]) },
          ]}>
          {results}
        </FilterView>
      ) : results}
      <TrustNote>BECCI checks opportunities before publication but does not endorse, guarantee or verify them unless marked “Officially verified”. Agree terms directly and do your own checks.</TrustNote>
    </main>
  );
}
