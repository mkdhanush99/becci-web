import Link from "next/link";
import { db } from "@/lib/db";
import { STATUS } from "@/lib/org";

export default async function Applications({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status = "" } = await searchParams;
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const [counts, list, usage, openTickets, pendingListings, unverified] = await Promise.all([
    db.member.groupBy({ by: ["status"], where: { role: "member" }, _count: true }),
    db.member.findMany({ where: { role: "member", ...(status ? { status } : { status: { not: "OTP_PENDING" } }) }, include: { community: true }, orderBy: { createdAt: "desc" }, take: 200 }),
    db.apiUsage.aggregate({ where: { at: { gte: monthStart } }, _sum: { costPaise: true }, _count: true }),
    db.ticket.count({ where: { status: { in: ["pending", "in_progress"] } } }),
    db.listing.count({ where: { OR: [{ status: "pending" }, { status: "approved", modNote: { not: "" } }] } }),
    db.referral.count({ where: { confirmedValue: { gt: 0 }, verified: false } }),
  ]);
  const c = Object.fromEntries(counts.map((x) => [x.status, x._count]));
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl">Membership applications</h1>
        <p className="text-sm text-slate">IDSpay this month: {usage._count} lookups · ₹{((usage._sum.costPaise ?? 0) / 100).toFixed(2)} + GST</p>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-5">
        {([["Active members", c.ACTIVE ?? 0, "/admin?status=ACTIVE"], ["Awaiting review", (c.TEMPORARY ?? 0) + (c.UNDER_VERIFICATION ?? 0), "/admin?status=TEMPORARY"],
          ["Open tickets", openTickets, "/admin/support"], ["Listings to moderate", pendingListings, "/admin/marketplace"], ["Business to verify", unverified, "/admin/networking"]] as const).map(([l, v, h]) => (
          <Link key={l} href={h} className="card hover:border-horizon"><p className="font-display text-3xl font-extrabold text-navy">{v}</p><p className="text-xs text-slate">{l}</p></Link>))}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href="/admin" className={`pill text-sm ${!status ? "bg-navy text-white" : ""}`}>All submitted</Link>
        {Object.entries(STATUS).filter(([k]) => k !== "DRAFT").map(([k, v]) => (
          <Link key={k} href={`/admin?status=${k}`} className={`pill text-sm ${status === k ? "bg-navy text-white" : ""}`}>{v.label} ({c[k] ?? 0})</Link>))}
      </div>
      <div className="mt-6 overflow-x-auto rounded-xl border border-mist bg-white">
        <table className="w-full min-w-[40rem] text-sm">
          <thead className="bg-tint text-left text-slate"><tr><th className="p-3">Name</th><th className="p-3">Type</th><th className="p-3">State · Community</th><th className="p-3">Status</th><th className="p-3">Applied</th></tr></thead>
          <tbody>
            {list.map((m) => (
              <tr key={m.id} className="border-t border-mist hover:bg-bone">
                <td className="p-3"><Link href={`/admin/m/${m.id}`} className="font-semibold text-bluetext">{m.name}</Link></td>
                <td className="p-3">{m.type === "BUSINESS" ? "Business" : "Individual"}</td>
                <td className="p-3">{m.community ? `${m.community.state} · ${m.community.name}` : <span className="text-red-800">Unlisted — manual</span>}</td>
                <td className="p-3">{STATUS[m.status]?.label}</td>
                <td className="p-3">{m.createdAt.toLocaleDateString("en-IN")}</td>
              </tr>))}
            {!list.length && <tr><td colSpan={5} className="p-6 text-center text-slate">No applications.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
