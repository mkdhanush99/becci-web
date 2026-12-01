import { db } from "@/lib/db";
import { people } from "@/lib/people";

const stageOf = (s?: string) =>
  !s ? "Invited" : s === "OTP_PENDING" ? "Applied" : s === "ACTIVE" ? "Activated" : s === "APPROVED" ? "Approved" : ["REJECTED", "CANCELLED"].includes(s) ? "Closed" : "OTP done";

export default async function AdminVisitors() {
  const invites = await db.invitation.findMany({ orderBy: { createdAt: "desc" }, take: 200 });
  const [inviters, joined] = await Promise.all([
    people(invites.map((i) => i.inviterId)),
    invites.length
      ? db.member.findMany({ where: { invitedBy: { in: invites.map((i) => i.token) } }, select: { invitedBy: true, status: true } })
      : [],
  ]);
  const statusByToken = new Map(joined.map((j) => [j.invitedBy, j.status]));
  const rows = invites.map((i) => ({ ...i, inviterName: inviters[i.inviterId]?.name ?? "Member", stage: stageOf(statusByToken.get(i.token)) }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl">Visitor management &amp; conversion</h1>
        <p className="mt-1 text-sm text-slate">Track member-invited visitors through registration and activation.</p>
      </div>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="card"><p className="font-display text-2xl font-bold text-navy">{rows.length}</p><p className="text-xs text-slate">Total invited</p></div>
        <div className="card"><p className="font-display text-2xl font-bold text-navy">{rows.filter((r) => r.stage !== "Invited").length}</p><p className="text-xs text-slate">Applied</p></div>
        <div className="card"><p className="font-display text-2xl font-bold text-navy">{rows.filter((r) => r.stage === "Approved" || r.stage === "Activated").length}</p><p className="text-xs text-slate">Approved / Active</p></div>
        <div className="card"><p className="font-display text-2xl font-bold text-navy">{rows.filter((r) => r.stage === "Activated").length}</p><p className="text-xs text-slate">Activated</p></div>
      </section>

      <div className="overflow-x-auto rounded-xl border border-mist bg-white">
        <table className="w-full min-w-[40rem] text-sm">
          <thead className="bg-tint text-left text-slate">
            <tr><th className="p-3">Visitor</th><th className="p-3">Invited by</th><th className="p-3">Stage</th><th className="p-3">Invited on</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-mist">
                <td className="p-3 font-semibold">{r.name}</td>
                <td className="p-3">{r.inviterName}</td>
                <td className="p-3"><span className="pill">{r.stage}</span></td>
                <td className="p-3">{r.createdAt.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={4} className="p-6 text-center text-slate">No visitor invitations yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
