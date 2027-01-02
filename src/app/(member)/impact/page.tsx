// BECCI Business Impact Ledger (/impact): the member's recorded outcomes, with verified and self-reported figures apart.
import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { day } from "@/lib/format";
import { inr, mayAct } from "@/lib/growth-policy";
import { OUT_SOURCES, OUT_STATUS, OUT_TONE, OUT_TYPES, PENDING, summarize, type OutStatus } from "@/lib/impact";
import { PageHead, type Tab } from "@/design/page-head";
import { Alert, ButtonLink, Card, EmptyState, KpiRow, StatusPill, TrustNote } from "@/design/ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Impact Ledger" };

const TABS: [string, string, OutStatus[] | null][] = [
  ["", "All", null], ["verified", "Verified", ["verified"]], ["review", "In verification", PENDING], ["action", "Drafts and clarifications", ["draft", "info_required"]], ["closed", "Not verified or withdrawn", ["rejected", "withdrawn"]],
];

export default async function ImpactPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const me = await requireMember();
  const q = (await searchParams).tab ?? "";
  const tab = TABS.find(([k]) => k === q) ?? TABS[0];
  const all = await db.businessOutcome.findMany({ where: { memberId: me.id }, orderBy: { updatedAt: "desc" } });
  const rows = tab[2] ? all.filter((o) => tab[2]!.includes(o.status as OutStatus)) : all;
  const s = summarize(all);
  const converted = await db.referral.count({ where: { fromId: me.id, status: "WON" } });
  const tabs: Tab[] = TABS.map(([k, l, ss]) => ({ key: k || "all", label: l, href: `/impact${k ? `?tab=${k}` : ""}`, count: ss ? all.filter((o) => ss.includes(o.status as OutStatus)).length : all.length }));
  return (
    <main className="flex w-full min-w-0 max-w-[1200px] flex-col gap-8 px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8" data-impact>
      <PageHead crumbs={[{ label: "BECCI identity" }, { label: "Impact Ledger" }]} title="Business Impact Ledger"
        description="The business outcomes BECCI helped you achieve. BECCI verifies each one before it counts."
        actions={mayAct(me) ? <ButtonLink href="/impact/new" iconLeft="plus">Record an outcome</ButtonLink> : undefined} tabs={tabs} active={tab[0] || "all"} />
      {!mayAct(me) && <Alert tone="info" title="Active members only">Recording outcomes is open to active BECCI members.</Alert>}
      <div data-impact-kpis>
        <KpiRow items={[
          { label: "Verified business value", value: s.verifiedValue, format: "inr", note: `${s.verified} verified outcome${s.verified === 1 ? "" : "s"}` },
          { label: "Awaiting verification", value: s.pending, note: s.pending ? `${inr(s.pendingClaimed)} claimed, not yet verified` : "Nothing waiting" },
          { label: "Outcomes recorded", value: s.recorded, note: `${s.drafts} draft or to clarify` },
          { label: "Referrals converted", value: converted, note: "Referrals you gave that were won (from Referrals)" },
          { label: "Partnerships formed", value: s.partnerships, note: "Verified" },
          { label: "Jobs created", value: s.verifiedJobs, note: "Verified" },
        ]} />
      </div>
      {rows.length === 0 ? (
        <Card className="p-2"><EmptyState icon="award" title={all.length ? "Nothing in this list" : "No outcomes recorded yet"} action={!all.length && mayAct(me) ? <ButtonLink href="/impact/new" variant="secondary">Record your first outcome</ButtonLink> : undefined}>
          {all.length ? "Choose another tab." : "When a referral, enquiry, Exchange opportunity or consortium turns into business, record it here with evidence."}
        </EmptyState></Card>
      ) : (
        <ul className="flex flex-col gap-3" data-outcomes>
          {rows.map((o) => (
            <li key={o.id}>
              <Link href={`/impact/${o.id}`} className="card-ds ds-motion flex flex-col gap-2 rounded-ds-lg border border-border-default bg-bg-surface p-5 hover:border-border-strong sm:flex-row sm:items-center sm:justify-between" data-outcome={o.ref}>
                <div className="flex min-w-0 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2"><StatusPill tone={OUT_TONE[o.status as OutStatus]}>{OUT_STATUS[o.status as OutStatus]}</StatusPill><span className="t-caption text-text-secondary">{OUT_TYPES[o.type as keyof typeof OUT_TYPES]} · {OUT_SOURCES[o.source as keyof typeof OUT_SOURCES]}</span></div>
                  <p className="t-label-l text-text-primary">{o.title}</p>
                  <p className="t-caption text-text-secondary">{o.ref}{o.outcomeDate ? ` · ${day(new Date(o.outcomeDate))}` : ""}</p>
                </div>
                <div className="t-body-s shrink-0 text-left tabular-nums sm:text-right">
                  {o.status === "verified" ? <><p className="t-label-l text-text-primary">{inr(o.verifiedValue)}</p><p className="text-text-secondary">verified{o.verifiedJobs ? ` · ${o.verifiedJobs} jobs` : ""}</p></>
                    : <><p className="t-label-l text-text-secondary">{inr(o.value)}</p><p className="text-text-tertiary">{PENDING.includes(o.status as OutStatus) ? "claimed, awaiting verification" : ["rejected", "withdrawn"].includes(o.status) ? "not counted" : "self-reported"}</p></>}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <TrustNote>Verified figures are the ones BECCI confirmed from evidence, which can be lower than the figure you entered. Self-reported figures are never added to verified totals, and referral values in the Growth Tracker are not added on top.</TrustNote>
    </main>
  );
}
