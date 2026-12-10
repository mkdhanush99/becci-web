// Community verification queue (admin). Separate from the member's declaration: a row exists only when a member
// submitted a certificate. Oldest first in the waiting tab.
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { scopedMemberIds } from "@/lib/jurisdiction-server";
import { CV_STATUS, CV_TONE, type CvStatus } from "@/lib/community-verification";
import { ago, day } from "@/lib/format";
import { AdminHeader } from "@/design/admin-shell";
import { QueueTabs, TD, TR, Table } from "@/design/admin-list";
import { EmptyState, KpiRow, StatusPill } from "@/design/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Community verification" };

const TABS: [string, string, CvStatus[]][] = [
  ["", "Pending", ["pending"]], ["review", "Under review", ["under_review"]], ["info", "Information asked", ["info_required"]],
  ["verified", "Verified", ["verified"]], ["rejected", "Rejected", ["rejected", "withdrawn"]],
];

export default async function CommunityVerify({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const a = await requireAdmin("operations", "see", { scoped: true });
  const ids = await scopedMemberIds(a.scope);
  const inScope = ids ? { memberId: { in: ids } } : {};
  const q = (await searchParams).q ?? "";
  const tab = TABS.find(([k]) => k === q) ?? TABS[0];
  const [rows, counts] = await Promise.all([
    db.communityVerification.findMany({ where: { status: { in: tab[2] }, ...inScope }, orderBy: { createdAt: tab[0] === "" ? "asc" : "desc" }, take: 200 }),
    db.communityVerification.groupBy({ by: ["status"], where: inScope, _count: true }),
  ]);
  const n = (ss: CvStatus[]) => counts.filter((c) => ss.includes(c.status as CvStatus)).reduce((s, c) => s + c._count, 0);
  const people = await db.member.findMany({ where: { id: { in: rows.map((r) => r.memberId) } }, select: { id: true, name: true } });
  const nameOf = new Map(people.map((p) => [p.id, p.name]));
  const oldest = n(["pending"]) ? (await db.communityVerification.findFirst({ where: { status: "pending", ...inScope }, orderBy: { createdAt: "asc" } }))?.createdAt : null;

  return (
    <>
      <AdminHeader title="Community verification" lead="Members declare a community and may submit a certificate. Choosing a community never verifies it: only an officer's decision here does." />
      <KpiRow className="mb-6" items={[
        { label: "Pending", value: n(["pending"]), note: oldest ? `Oldest ${ago(oldest)}` : "Queue clear" },
        { label: "Open (all stages)", value: n(["pending", "under_review", "info_required"]) },
        { label: "Verified", value: n(["verified"]) },
      ]} />
      <div className="mb-4"><QueueTabs items={TABS.map(([k, l, ss]) => ({ label: l, href: `/admin/community-verify${k ? `?q=${k}` : ""}`, active: tab[0] === k, count: n(ss) }))} /></div>
      {rows.length ? (
        <Table head={["Reference", "Member", "Declared community", "State", "Status", tab[0] === "" ? "Waiting" : "Updated"]} min={760}>
          {rows.map((r) => (
            <tr key={r.id} className={TR} data-cv-row={r.ref}>
              <td className={TD}><Link href={`/admin/community-verify/${r.id}`} className="t-label-m tabular-nums text-text-accent hover:underline">{r.ref}</Link></td>
              <td className={TD}>{nameOf.get(r.memberId) ?? "—"}</td>
              <td className={TD}>{r.declared || "—"}</td>
              <td className={TD}>{r.state || "—"}</td>
              <td className={TD}><StatusPill tone={CV_TONE[r.status as CvStatus]}>{CV_STATUS[r.status as CvStatus]}</StatusPill></td>
              <td className={TD + " whitespace-nowrap"}>{tab[0] === "" ? ago(r.createdAt) : day(r.reviewedAt ?? r.updatedAt)}</td>
            </tr>
          ))}
        </Table>
      ) : <EmptyState icon="check-circle" title={tab[0] === "" ? "No certificates waiting" : "Nothing here"}>{tab[0] === "" ? "New submissions appear here, oldest first." : "No requests in this list."}</EmptyState>}
    </>
  );
}
