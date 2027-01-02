// Biz Connect (admin): applications, approved members awaiting payment, active and expired memberships.
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { memberWhere } from "@/lib/jurisdiction";
import { BIZ_STATUS } from "@/lib/bizconnect";
import { AdminHeader } from "@/design/admin-shell";
import { TD, TR, Table } from "@/design/admin-list";
import { EmptyState, KpiRow, StatusPill, cx } from "@/design/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Biz Connect" };

const TABS = [["open", "Applications", ["applied", "contacted"]], ["approved", "Awaiting payment", ["approved"]], ["active", "Active", ["active"]], ["expired", "Expired", ["expired"]], ["closed", "Declined or withdrawn", ["rejected", "withdrawn"]]] as const;
const d2 = (d: Date) => d.toLocaleDateString("en-IN", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });

export default async function AdminBizConnect({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const a = await requireAdmin("operations", "see", { scoped: true });
  const want = (await searchParams).tab;
  const tab = TABS.find(([k]) => k === want) ?? TABS[0];
  const ids = a.scope.national ? null : (await db.member.findMany({ where: memberWhere(a.scope), select: { id: true } })).map((m) => m.id);
  const inScope = ids ? { memberId: { in: ids } } : {};
  const [rows, counts] = await Promise.all([
    db.bizConnect.findMany({ where: { ...inScope, status: { in: [...tab[2]] } }, orderBy: { updatedAt: "desc" }, take: 300 }),
    db.bizConnect.groupBy({ by: ["status"], where: inScope, _count: true }),
  ]);
  const n = (st: readonly string[]) => counts.filter((c) => st.includes(c.status)).reduce((x, c) => x + c._count, 0);
  const members = new Map((await db.member.findMany({ where: { id: { in: rows.map((r) => r.memberId) } }, select: { id: true, name: true } })).map((m) => [m.id, m.name]));
  const chapters = new Map((await db.chapter.findMany({ where: { id: { in: rows.map((r) => r.chapterId!).filter(Boolean) } }, select: { id: true, name: true } })).map((c) => [c.id, c.name]));
  return (
    <>
      <AdminHeader title="Biz Connect" lead="Admission is through this backend only: contact and verify the applicant, allocate a chapter and business category (one per category per chapter), approve, then send the official payment link. Payment activates the membership." />
      <KpiRow className="mb-6" items={[{ label: "Applications", value: n(["applied", "contacted"]) }, { label: "Awaiting payment", value: n(["approved"]) }, { label: "Active", value: n(["active"]) }, { label: "Expired", value: n(["expired"]) }]} />
      <nav aria-label="Biz Connect lists" className="mb-4 flex gap-1 overflow-x-auto border-b border-border-default">
        {TABS.map(([k, label, st]) => <Link key={k} href={`/admin/biz-connect?tab=${k}`} aria-current={k === tab[0] ? "page" : undefined} className={cx("t-label-m -mb-px whitespace-nowrap border-b-2 px-3 py-2.5", k === tab[0] ? "border-action-primary text-text-primary" : "border-transparent text-text-secondary")}>{label} ({n(st)})</Link>)}
        <Link href="/admin/biz-connect/charges" className="t-label-m -mb-px ml-auto whitespace-nowrap border-b-2 border-transparent px-3 py-2.5 text-text-accent">Event charges</Link>
      </nav>
      {rows.length ? (
        <Table head={["Member", "Business", "Category", "Location", "Chapter", "Status", "Date"]} min={900}>
          {rows.map((r) => (
            <tr key={r.id} className={TR} data-biz-row={r.status}>
              <td className={TD}><Link href={`/admin/biz-connect/${r.id}`} className="t-label-m text-text-accent hover:underline">{members.get(r.memberId) ?? "Member"}</Link></td>
              <td className={TD}>{r.businessName}</td>
              <td className={TD}>{r.businessCategory}</td>
              <td className={TD}>{[r.city, r.district, r.state].filter(Boolean).join(", ")}</td>
              <td className={TD}>{r.chapterId ? chapters.get(r.chapterId) ?? "—" : <span className="text-text-tertiary">Not allocated</span>}</td>
              <td className={TD}><StatusPill tone={r.status === "active" ? "success" : ["expired", "approved"].includes(r.status) ? "warning" : "neutral"}>{BIZ_STATUS[r.status]}</StatusPill></td>
              <td className={TD + " tabular-nums"}>{r.status === "active" && r.validUntil ? `until ${d2(r.validUntil)}` : d2(r.updatedAt)}</td>
            </tr>
          ))}
        </Table>
      ) : <EmptyState icon="briefcase" title="Nothing here">No Biz Connect records in this list.</EmptyState>}
    </>
  );
}
