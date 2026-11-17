import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { audit, requireAdmin } from "@/lib/auth";
import { people } from "@/lib/people";
import { REF_STATUS } from "@/lib/referrals";

async function setVerified(id: number, verified: boolean) {
  "use server";
  const admin = await requireAdmin();
  await db.referral.update({ where: { id }, data: { verified } });
  await audit(admin.id, verified ? "referral:verify" : "referral:unverify", `referral ${id}`);
  revalidatePath("/admin/networking");
}

export default async function AdminNetworking() {
  const list = await db.referral.findMany({ where: { confirmedValue: { gt: 0 } }, orderBy: [{ verified: "asc" }, { updatedAt: "desc" }] });
  const who = await people(list.flatMap((r) => [r.fromId, r.toId]));
  return (
    <div>
      <h1 className="text-2xl">Referral business verification</h1>
      <p className="mt-1 text-sm text-slate">Only verified business counts toward public figures and leaderboards. Check with both members before verifying.</p>
      <div className="mt-4 overflow-x-auto rounded-xl border border-mist bg-white">
        <table className="w-full min-w-[44rem] text-sm"><thead className="bg-tint text-left text-slate"><tr><th className="p-3">Referral</th><th className="p-3">Giver → Receiver</th><th className="p-3">Confirmed ₹</th><th className="p-3">Orders</th><th className="p-3">Status</th><th className="p-3" /></tr></thead>
          <tbody>{list.map((r) => (
            <tr key={r.id} className="border-t border-mist">
              <td className="p-3">{r.prospect}</td><td className="p-3">{who[r.fromId]?.name} → {who[r.toId]?.name}</td>
              <td className="p-3">₹{r.confirmedValue.toLocaleString("en-IN")} <span className="text-xs text-slate">(est ₹{r.estValue.toLocaleString("en-IN")})</span></td>
              <td className="p-3">{r.orders}</td><td className="p-3">{REF_STATUS[r.status]}</td>
              <td className="p-3"><form action={setVerified.bind(null, r.id, !r.verified)}><button className={r.verified ? "text-sm text-slate" : "btn text-sm"}>{r.verified ? "Unverify" : "Verify"}</button></form></td>
            </tr>))}
            {!list.length && <tr><td colSpan={6} className="p-6 text-center text-slate">No converted referrals yet.</td></tr>}</tbody></table>
      </div>
    </div>
  );
}
