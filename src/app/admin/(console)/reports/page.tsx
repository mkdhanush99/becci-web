import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { STATUS } from "@/lib/org";
import { DUE_DAYS, istDay, today } from "@/lib/membership";
import { REF_STATUS, inr } from "@/lib/referrals";
import { AdminHeader } from "@/design/admin-shell";
import { KpiRow, btnClass } from "@/design/ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Platform Reports · Admin" };

export default async function AdminReportsPage() {
  await requireAdmin("operations", "see");

  const [
    memberGroups,
    referralGroups,
    wonAgg,
    verifiedAgg,
    eventsCount,
    oneToOneCount,
    visitorCount,
    openTickets,
    openRecovery,
    openDataReqs,
    paidThisYear,
    renewalsDue,
  ] = await Promise.all([
    db.member.groupBy({ by: ["status"], _count: { _all: true } }),
    db.referral.groupBy({ by: ["status"], _count: { _all: true } }),
    db.referral.aggregate({ where: { status: "WON" }, _sum: { confirmedValue: true } }),
    db.referral.aggregate({ where: { status: "WON", verified: true }, _sum: { confirmedValue: true } }),
    db.event.count(),
    db.meeting.count({ where: { status: "completed" } }),
    db.invitation.count(),
    db.ticket.count({ where: { status: { in: ["pending", "in_progress"] } } }),
    db.recoveryRequest.count({ where: { status: "OPEN" } }),
    db.dataRequest.count({ where: { status: "OPEN" } }),
    db.payment.aggregate({ where: { voidedAt: null, paidOn: { gte: new Date(`${istDay(new Date()).slice(0, 4)}-01-01T00:00:00.000Z`) } }, _sum: { amount: true }, _count: true }),
    db.member.count({ where: { role: "member", status: "ACTIVE", validUntil: { gte: today(), lte: new Date(today().getTime() + DUE_DAYS * 864e5) } } }),
  ]);

  const totalMembers = memberGroups.reduce((a, b) => a + b._count._all, 0);
  const totalReferrals = referralGroups.reduce((a, b) => a + b._count._all, 0);
  const wonValue = wonAgg._sum.confirmedValue ?? 0;
  const verifiedValue = verifiedAgg._sum.confirmedValue ?? 0;

  const rows = (items: [string, number][]) => (
    <ul className="divide-y divide-border-subtle">
      {items.map(([k, v]) => <li key={k} className="t-body-m flex items-center justify-between py-2.5"><span className="text-text-primary">{k}</span><span className="tabular-nums text-text-secondary">{v}</span></li>)}
    </ul>
  );
  return (
    <>
      <AdminHeader title="Platform reports" lead="Live counts across membership, referrals, chapter activity and support queues."
        actions={<Link href="/admin/export" className={btnClass("secondary")}>Export CSV</Link>} />
      <KpiRow items={[
        { label: "Members", value: totalMembers, href: "/admin/members" },
        { label: "Referrals", value: totalReferrals, href: "/admin/referrals" },
        { label: "Closed business value", value: wonValue, format: "inr", note: `${inr(verifiedValue)} verified` },
        { label: "Payments recorded this year", value: paidThisYear._sum.amount ?? 0, format: "inr", note: `${paidThisYear._count} receipt${paidThisYear._count === 1 ? "" : "s"}, voided excluded` },
        { label: "Renewals due", value: renewalsDue, href: "/admin/members?status=due", note: `next ${DUE_DAYS} days` },
        { label: "Open operations queue", value: openTickets + openRecovery + openDataReqs, href: "/admin/support", note: `${openTickets} tickets, ${openRecovery} recovery, ${openDataReqs} data` },
      ]} />
      <div className="mt-8 grid gap-8 md:grid-cols-2">
        <section>
          <h2 className="t-h3 text-text-primary">Membership by status</h2>
          {memberGroups.length ? rows(memberGroups.sort((a, b) => b._count._all - a._count._all).map((g) => [STATUS[g.status]?.label ?? g.status, g._count._all])) : <p className="t-body-s mt-2 text-text-secondary">No members recorded.</p>}
        </section>
        <section>
          <h2 className="t-h3 text-text-primary">Biz Connect activity</h2>
          {rows([["Chapter events", eventsCount], ["1:1 meetings held", oneToOneCount], ["Visitor invitations", visitorCount], ...referralGroups.map((g) => [`Referrals: ${(REF_STATUS[g.status] ?? g.status).toLowerCase()}`, g._count._all] as [string, number])])}
        </section>
      </div>
    </>
  );
}
