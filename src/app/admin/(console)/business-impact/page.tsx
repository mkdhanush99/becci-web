// Business impact (Membership operations; state and district admins see only their jurisdiction).
// Report: verified figures only, from verified outcomes and the reviewer's figures. Queue: outcomes to verify.
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { scopedMemberIds } from "@/lib/jurisdiction-server";
import { ago, day } from "@/lib/format";
import { inr } from "@/lib/growth-policy";
import { OUT_STATUS, OUT_TONE, OUT_TYPES, PENDING, summarize, type OutStatus } from "@/lib/impact";
import { AdminHeader } from "@/design/admin-shell";
import { FilterBar, FilterSearch, QueueTabs, TD, TR, Table } from "@/design/admin-list";
import { EmptyState, KpiRow, StatusPill, btnClass } from "@/design/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Business impact" };

const QUEUE: [string, string, OutStatus[]][] = [
  ["", "To verify", PENDING], ["info", "Clarification asked", ["info_required"]], ["verified", "Verified", ["verified"]], ["rejected", "Not verified", ["rejected"]], ["withdrawn", "Withdrawn", ["withdrawn"]],
];

function Breakdown({ title, rows, testId }: { title: string; rows: { k: string; n: number; v: number; j: number }[]; testId: string }) {
  return (
    <section className="flex min-w-0 flex-col gap-2" data-breakdown={testId}>
      <h2 className="t-h4">{title}</h2>
      {rows.length ? (
        <Table head={["", "Outcomes", "Verified value", "Jobs"]} min={300} label={title}>
          {rows.map((r) => <tr key={r.k} className={TR}><td className={TD}>{r.k}</td><td className={TD}>{r.n}</td><td className={TD}>{inr(r.v)}</td><td className={TD}>{r.j}</td></tr>)}
        </Table>
      ) : <p className="t-body-s text-text-secondary">No verified outcomes yet.</p>}
    </section>
  );
}

export default async function BusinessImpact({ searchParams }: { searchParams: Promise<{ view?: string; q?: string; s?: string }> }) {
  const a = await requireAdmin("operations", "see", { scoped: true });
  const sp = await searchParams;
  const ids = await scopedMemberIds(a.scope);
  const inScope = ids ? { memberId: { in: ids } } : {};
  const all = await db.businessOutcome.findMany({ where: inScope, select: { id: true, status: true, type: true, value: true, jobs: true, customers: true, verifiedValue: true, verifiedJobs: true, state: true, district: true, industry: true, chapterId: true, source: true } });
  const view = sp.view === "queue" ? "queue" : "report";
  const tabs = <QueueTabs items={[{ label: "Report", href: "/admin/business-impact", active: view === "report" }, { label: `Verification queue`, href: "/admin/business-impact?view=queue", active: view === "queue", count: all.filter((o) => PENDING.includes(o.status as OutStatus)).length }]} />;
  const header = <AdminHeader title="Business impact" lead={`Outcomes members record from referrals, enquiries, Exchange opportunities and consortiums. Totals count verified outcomes only, at the verified figures.${ids ? " Showing your jurisdiction." : ""}`}
    actions={<a href="/admin/business-impact/export" className={btnClass("secondary")} download>Download CSV</a>} />;

  if (view === "report") {
    const s = summarize(all);
    const ver = all.filter((o) => o.status === "verified");
    const group = (key: (o: (typeof ver)[number]) => string) => {
      const m = new Map<string, { k: string; n: number; v: number; j: number }>();
      for (const o of ver) { const k = key(o) || "Not recorded"; const r = m.get(k) ?? { k, n: 0, v: 0, j: 0 }; r.n++; r.v += o.verifiedValue; r.j += o.verifiedJobs; m.set(k, r); }
      return [...m.values()].sort((x, y) => y.v - x.v || y.n - x.n).slice(0, 15);
    };
    const chapters = new Map((await db.chapter.findMany({ where: { id: { in: ver.map((o) => o.chapterId).filter((x): x is number => x != null) } }, select: { id: true, name: true } })).map((c) => [c.id, c.name]));
    // Opportunity conversion: Exchange opportunities that reached publication vs those behind at least one verified outcome.
    const oppLinks = await db.outcomeLink.findMany({ where: { kind: "opportunity", outcomeId: { in: ver.map((o) => o.id) } }, select: { ref: true } });
    const convertedOpps = new Set((await db.opportunityResponse.findMany({ where: { id: { in: oppLinks.map((l) => l.ref) } }, select: { opportunityId: true } })).map((r) => r.opportunityId));
    const published = await db.opportunity.count({ where: { status: { in: ["published", "responses", "closed", "expired"] }, ...(ids ? { ownerId: { in: ids } } : {}) } });
    const conLinks = await db.outcomeLink.count({ where: { kind: "consortium", outcomeId: { in: ver.map((o) => o.id) } } });
    return (
      <>
        {header}
        <div className="mb-6">{tabs}</div>
        {all.length === 0 ? <EmptyState icon="award" title="No outcomes recorded yet">Figures appear here once members record outcomes and BECCI verifies them. Nothing is estimated.</EmptyState> : (
          <div className="flex flex-col gap-8" data-impact-report>
            <KpiRow items={[
              { label: "Verified outcomes", value: s.verified }, { label: "Verified business value", value: s.verifiedValue, format: "inr" }, { label: "Verified jobs created", value: s.verifiedJobs },
              { label: "Awaiting verification", value: s.pending, note: `${inr(s.pendingClaimed)} claimed, not verified`, href: "/admin/business-impact?view=queue" },
              { label: "Opportunity conversion", value: published ? `${Math.round((convertedOpps.size / published) * 100)}%` : "—", note: `${convertedOpps.size} of ${published} published Exchange opportunities led to a verified outcome` },
              { label: "Consortium outcomes", value: conLinks, note: "Verified outcomes from consortiums" },
            ]} />
            <div className="grid gap-8 xl:grid-cols-2">
              <Breakdown title="By state" rows={group((o) => o.state)} testId="state" />
              <Breakdown title="By district" rows={group((o) => [o.district, o.state].filter(Boolean).join(", "))} testId="district" />
              <Breakdown title="By industry" rows={group((o) => o.industry)} testId="industry" />
              <Breakdown title="By chapter" rows={group((o) => (o.chapterId != null ? chapters.get(o.chapterId) ?? "" : "No home chapter"))} testId="chapter" />
              <Breakdown title="By type of outcome" rows={group((o) => OUT_TYPES[o.type as keyof typeof OUT_TYPES] ?? o.type)} testId="type" />
            </div>
            <p className="t-caption text-text-secondary">{s.rejected} outcome{s.rejected === 1 ? " was" : "s were"} not verified and {s.drafts} {s.drafts === 1 ? "is" : "are"} still self-reported drafts; neither is included above. Referral values in the Growth Tracker are reported separately and are not added here.</p>
          </div>
        )}
      </>
    );
  }

  const tab = QUEUE.find(([k]) => k === (sp.q ?? "")) ?? QUEUE[0];
  const s = (sp.s ?? "").trim().slice(0, 80);
  const rows = await db.businessOutcome.findMany({ where: { ...inScope, status: { in: tab[2] }, ...(s ? { OR: [{ title: { contains: s } }, { ref: { contains: s } }] } : {}) }, orderBy: { updatedAt: tab[0] === "" ? "asc" : "desc" }, take: 200 });
  const names = new Map((await db.member.findMany({ where: { id: { in: rows.map((r) => r.memberId) } }, select: { id: true, name: true } })).map((m) => [m.id, m.name]));
  const count = (ss: OutStatus[]) => all.filter((o) => ss.includes(o.status as OutStatus)).length;
  return (
    <>
      {header}
      <div className="mb-4 flex flex-col gap-4">
        {tabs}
        <QueueTabs items={QUEUE.map(([k, l, ss]) => ({ label: l, href: `/admin/business-impact?view=queue${k ? `&q=${k}` : ""}`, active: tab[0] === k, count: count(ss) }))} />
        <FilterBar action="/admin/business-impact" hidden={{ view: "queue", ...(tab[0] ? { q: tab[0] } : {}) }}><FilterSearch name="s" value={s} placeholder="Title or reference" /></FilterBar>
      </div>
      {rows.length ? (
        <Table head={["Reference", "Outcome", "Member", "Type", "Claimed", "Status", "Date", tab[0] === "" ? "Waiting" : "Updated"]} min={960}>
          {rows.map((o) => (
            <tr key={o.id} className={TR} data-out-row={o.ref}>
              <td className={TD}><Link href={`/admin/business-impact/${o.id}`} className="t-label-m text-text-accent hover:underline">{o.ref}</Link></td>
              <td className={TD}>{o.title}</td><td className={TD}>{names.get(o.memberId) ?? "—"}</td>
              <td className={TD}>{OUT_TYPES[o.type as keyof typeof OUT_TYPES]}</td><td className={TD}>{inr(o.value)}</td>
              <td className={TD}><StatusPill tone={OUT_TONE[o.status as OutStatus]}>{OUT_STATUS[o.status as OutStatus]}</StatusPill></td>
              <td className={TD + " whitespace-nowrap"}>{o.outcomeDate ? day(new Date(o.outcomeDate)) : "—"}</td><td className={TD + " whitespace-nowrap"}>{ago(o.updatedAt)}</td>
            </tr>))}
        </Table>
      ) : <EmptyState icon="check-circle" title={tab[0] === "" ? "Nothing waiting for verification" : "Nothing here"}>{tab[0] === "" ? "Submitted outcomes appear here, oldest first." : "No outcomes in this list."}</EmptyState>}
    </>
  );
}
