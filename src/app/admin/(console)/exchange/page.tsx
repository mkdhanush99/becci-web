// Opportunity Exchange moderation (national; Moderate content capability). Queue tabs, search and reports.
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { ago, day } from "@/lib/format";
import { istDate } from "@/lib/growth-policy";
import { OPP_CATEGORIES, OPP_STATUS, OPP_TONE, effectiveStatus, type OppStatus } from "@/lib/exchange-opportunity";
import { AdminHeader } from "@/design/admin-shell";
import { FilterBar, FilterSearch, QueueTabs, TD, TR, Table } from "@/design/admin-list";
import { EmptyState, StatusPill, btnClass } from "@/design/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Opportunity Exchange" };

const TABS: [string, string, OppStatus[]][] = [
  ["", "To review", ["submitted", "under_review"]], ["info", "Clarification asked", ["info_required"]], ["live", "Published", ["published", "responses"]],
  ["suspended", "Suspended", ["suspended"]], ["ended", "Closed or expired", ["closed", "expired", "withdrawn"]], ["rejected", "Not published", ["rejected"]], ["reported", "Reported", []],
];

export default async function AdminExchange({ searchParams }: { searchParams: Promise<{ q?: string; s?: string }> }) {
  await requireAdmin("moderation", "see");
  const sp = await searchParams;
  const tab = TABS.find(([k]) => k === (sp.q ?? "")) ?? TABS[0];
  const s = (sp.s ?? "").trim().slice(0, 80);
  const reported = await db.moderationCase.findMany({ where: { itemKind: "opportunity", source: "reported", status: "open" }, select: { itemRef: true, reason: true } });
  const search = s ? { OR: [{ title: { contains: s } }, { ref: { contains: s } }, { organisation: { contains: s } }] } : {};
  const where = tab[0] === "reported" ? { id: { in: reported.map((r) => r.itemRef) }, ...search } : { status: { in: tab[2] }, ...search };
  const [rows, counts] = await Promise.all([
    db.opportunity.findMany({ where, orderBy: { updatedAt: tab[0] === "" ? "asc" : "desc" }, take: 200 }),
    db.opportunity.groupBy({ by: ["status"], _count: true }),
  ]);
  const n = (ss: OppStatus[]) => counts.filter((c) => ss.includes(c.status as OppStatus)).reduce((x, c) => x + c._count, 0);
  const owners = new Map((await db.member.findMany({ where: { id: { in: rows.map((r) => r.ownerId) } }, select: { id: true, name: true } })).map((m) => [m.id, m.name]));
  const reportedIds = new Set(reported.map((r) => r.itemRef));
  const today = istDate();
  return (
    <>
      <AdminHeader title="Opportunity Exchange" lead="Member opportunities are published only after review here. Publishing is not an endorsement; mark one “Officially verified” only with a recorded reference."
        actions={<a href="/admin/exchange/export" className={btnClass("secondary")} download>Download CSV</a>} />
      <div className="mb-4 flex flex-col gap-4">
        <QueueTabs items={TABS.map(([k, l, ss]) => ({ label: l, href: `/admin/exchange${k ? `?q=${k}` : ""}`, active: tab[0] === k, count: k === "reported" ? reported.length : n(ss) }))} />
        <FilterBar action="/admin/exchange" hidden={tab[0] ? { q: tab[0] } : undefined}><FilterSearch name="s" value={s} placeholder="Title, reference or business" /></FilterBar>
      </div>
      {rows.length ? (
        <Table head={["Reference", "Opportunity", "Owner", "Category", "Status", "Closes", tab[0] === "" ? "Waiting" : "Updated"]} min={900}>
          {rows.map((o) => { const st = effectiveStatus(o, today); return (
            <tr key={o.id} className={TR} data-opp-row={o.ref}>
              <td className={TD}><Link href={`/admin/exchange/${o.id}`} className="t-label-m tabular-nums text-text-accent hover:underline">{o.ref}</Link></td>
              <td className={TD}>{o.title}{reportedIds.has(o.id) && <span className="ml-2"><StatusPill tone="error">Reported</StatusPill></span>}</td>
              <td className={TD}>{owners.get(o.ownerId) ?? "—"}</td>
              <td className={TD}>{OPP_CATEGORIES[o.category as keyof typeof OPP_CATEGORIES] ?? o.category}</td>
              <td className={TD}><StatusPill tone={OPP_TONE[st]}>{OPP_STATUS[st]}</StatusPill></td>
              <td className={TD + " whitespace-nowrap"}>{o.closesOn ? day(o.closesOn) : "—"}</td>
              <td className={TD + " whitespace-nowrap"}>{ago(o.updatedAt)}</td>
            </tr>); })}
        </Table>
      ) : <EmptyState icon="check-circle" title={tab[0] === "" ? "Nothing waiting for review" : "Nothing here"}>{tab[0] === "" ? "Submitted opportunities appear here, oldest first." : "No opportunities in this list."}</EmptyState>}
    </>
  );
}
