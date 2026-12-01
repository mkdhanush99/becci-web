import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { audit, requireAdmin } from "@/lib/auth";
import { people } from "@/lib/people";
import { REF_STATUS, inr } from "@/lib/referrals";

async function setVerified(id: number, verified: boolean) {
  "use server";
  const admin = await requireAdmin();
  const r = await db.referral.update({ where: { id }, data: { verified } });
  await audit(admin.id, verified ? "referral:verify" : "referral:unverify", `referral ${id} (${r.prospect})`);
  revalidatePath("/admin/referrals");
  revalidatePath("/referrals");
}

export default async function AdminReferrals({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status = "" } = await searchParams;
  const list = await db.referral.findMany({
    where: status ? { status } : {},
    orderBy: [{ verified: "asc" }, { updatedAt: "desc" }],
    take: 200,
  });
  const who = await people(list.flatMap((r) => [r.fromId, r.toId]));

  const totalConfirmed = list.reduce((a, r) => a + r.confirmedValue, 0);
  const totalVerified = list.filter((r) => r.verified).reduce((a, r) => a + r.confirmedValue, 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl">Referral monitoring &amp; closure verification</h1>
        <p className="mt-1 text-sm text-slate">Track all referral stages and verify closed business before it counts toward public leaderboards.</p>
      </div>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="card"><p className="font-display text-2xl font-bold text-navy">{list.length}</p><p className="text-xs text-slate">Total referrals</p></div>
        <div className="card"><p className="font-display text-2xl font-bold text-navy">{list.filter((r) => r.status === "WON" || r.confirmedValue > 0).length}</p><p className="text-xs text-slate">Won / converted</p></div>
        <div className="card"><p className="font-display text-2xl font-bold text-navy">{inr(totalConfirmed)}</p><p className="text-xs text-slate">Claimed value</p></div>
        <div className="card"><p className="font-display text-2xl font-bold text-navy">{inr(totalVerified)}</p><p className="text-xs text-slate">Verified value</p></div>
      </section>

      <form className="flex flex-wrap gap-2">
        <select name="status" defaultValue={status} className="field max-w-56">
          <option value="">All stages</option>
          {Object.entries(REF_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <button className="btn">Filter</button>
      </form>

      <div className="overflow-x-auto rounded-xl border border-mist bg-white">
        <table className="w-full min-w-[46rem] text-sm">
          <thead className="bg-tint text-left text-slate">
            <tr><th className="p-3">Prospect</th><th className="p-3">Giver → Receiver</th><th className="p-3">Stage</th><th className="p-3">Confirmed ₹</th><th className="p-3">Orders</th><th className="p-3">Verification</th></tr>
          </thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.id} className="border-t border-mist">
                <td className="p-3 font-semibold">{r.prospect}</td>
                <td className="p-3">{who[r.fromId]?.name} → {who[r.toId]?.name}</td>
                <td className="p-3"><span className="pill">{REF_STATUS[r.status] ?? r.status}</span></td>
                <td className="p-3">{r.confirmedValue > 0 ? inr(r.confirmedValue) : r.estValue > 0 ? `Est. ${inr(r.estValue)}` : "—"}</td>
                <td className="p-3">{r.orders || "—"}</td>
                <td className="p-3">
                  {r.confirmedValue > 0 ? (
                    <form action={setVerified.bind(null, r.id, !r.verified)}>
                      <button className={r.verified ? "text-xs font-semibold text-slate underline" : "btn text-xs"}>{r.verified ? "Unverify" : "Verify closure"}</button>
                    </form>
                  ) : <span className="text-xs text-slate">Pending value</span>}
                </td>
              </tr>
            ))}
            {!list.length && <tr><td colSpan={6} className="p-6 text-center text-slate">No referrals found.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
