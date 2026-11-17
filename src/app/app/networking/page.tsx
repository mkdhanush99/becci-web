import { notFound } from "next/navigation";
import { can, requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { people } from "@/lib/people";
import { NEXT, POSITIVE_SET, REF_STATUS } from "@/lib/referrals";
import { giveReferral, updateReferral } from "./actions";

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export default async function Networking() {
  const m = await requireMember();
  if (!can(m, "networking")) notFound(); // Networking Membership only — enforced server-side
  const [peers, given, received, board] = await Promise.all([
    db.member.findMany({ where: { status: "ACTIVE", id: { not: m.id }, category: { features: { contains: "networking" } } }, select: { id: true, name: true, data: true }, orderBy: { name: "asc" } }),
    db.referral.findMany({ where: { fromId: m.id }, orderBy: { updatedAt: "desc" } }),
    db.referral.findMany({ where: { toId: m.id }, orderBy: { updatedAt: "desc" } }),
    db.referral.groupBy({ by: ["fromId"], where: { verified: true }, _sum: { confirmedValue: true }, _count: true, orderBy: { _sum: { confirmedValue: "desc" } }, take: 5 }),
  ]);
  const who = await people([...given.map((r) => r.toId), ...received.map((r) => r.fromId), ...board.map((b) => b.fromId)]);
  const ratings = given.filter((r) => r.rating);
  const stats = [
    ["Referrals given", given.length], ["Received", received.length], ["Acknowledged", received.filter((r) => r.ackAt).length],
    ["Positive", given.filter((r) => POSITIVE_SET.includes(r.status) || r.status === "CLOSED" && r.confirmedValue > 0).length],
    ["Converted", given.filter((r) => r.confirmedValue > 0).length],
    ["Verified value", inr(given.filter((r) => r.verified).reduce((a, r) => a + r.confirmedValue, 0))],
    ["Claimed value", inr(given.reduce((a, r) => a + r.confirmedValue, 0))],
    ["Orders (volume)", given.reduce((a, r) => a + r.orders, 0)],
    ["Rating", ratings.length ? `${(ratings.reduce((a, r) => a + r.rating, 0) / ratings.length).toFixed(1)} ★` : "—"],
  ] as const;
  return (
    <div className="space-y-6">
      <h1 className="text-2xl">Business Networking</h1>
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {stats.map(([l, v]) => <div key={l} className="card"><p className="font-display text-2xl font-extrabold text-navy">{v}</p><p className="text-xs text-slate">{l}</p></div>)}
      </section>
      <p className="text-xs text-slate">Claimed value is entered by the receiving member; verified value is confirmed by BECCI. Public figures use verified value only.</p>

      <section className="card">
        <h2 className="text-lg">Referrals to you</h2>
        <ul className="mt-3 divide-y divide-mist">{received.map((r) => (
          <li key={r.id} className="py-3">
            <div className="flex flex-wrap items-center justify-between gap-2"><p><b>{r.prospect}</b> <span className="text-sm text-slate">from {who[r.fromId]?.name}</span></p><span className="pill">{REF_STATUS[r.status]}</span></div>
            <p className="text-sm text-slate">{r.details}{r.prospectContact && ` · Contact: ${r.prospectContact}`}</p>
            {(r.status === "SUBMITTED" || NEXT[r.status]) && (
              <form action={updateReferral.bind(null, r.id)} className="mt-2 flex flex-wrap items-end gap-2">
                <select name="status" className="field max-w-64" aria-label="Next status">
                  {(r.status === "SUBMITTED" ? ["ACKNOWLEDGED"] : NEXT[r.status]).map((s) => <option key={s} value={s}>{REF_STATUS[s]}</option>)}
                </select>
                {NEXT[r.status]?.includes("WON") && <>
                  <input name="estValue" type="number" min={0} placeholder="Estimated ₹" className="field max-w-36" />
                  <input name="confirmedValue" type="number" min={0} placeholder="Confirmed ₹ (if won)" className="field max-w-44" />
                  <input name="orders" type="number" min={0} placeholder="Orders" className="field max-w-28" />
                </>}
                {NEXT[r.status]?.includes("CLOSED") && !r.rating && <>
                  <select name="rating" className="field max-w-36" aria-label="Rate the referral"><option value="">Rate giver</option>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} ★</option>)}</select>
                  <input name="feedback" placeholder="Feedback (optional)" className="field max-w-60" />
                </>}
                <button className="btn">Update</button>
              </form>)}
          </li>))}
          {!received.length && <li className="py-4 text-slate">None yet.</li>}</ul>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <form action={giveReferral} className="card space-y-3">
          <h2 className="text-lg">Give a referral</h2>
          <p className="text-xs text-slate">Introduce a genuine prospective customer from <b>outside</b> BECCI. Member-to-member trade belongs in the Marketplace.</p>
          <select name="toId" required className="field" aria-label="Member"><option value="">Refer to member…</option>{peers.map((p) => <option key={p.id} value={p.id}>{p.name}{JSON.parse(p.data).enterpriseName ? ` — ${JSON.parse(p.data).enterpriseName}` : ""}</option>)}</select>
          <input name="prospect" required placeholder="Prospect name / company" className="field" />
          <input name="prospectContact" placeholder="Prospect contact (with their permission)" className="field" />
          <textarea name="details" required rows={3} placeholder="What do they need?" className="field" />
          <button className="btn">Send referral</button>
        </form>
        <section className="card">
          <h2 className="text-lg">Leaderboard — verified business</h2>
          <ol className="mt-3 space-y-2">{board.map((b, i) => (
            <li key={b.fromId} className="flex justify-between gap-2"><span><b className="text-teal">{i + 1}.</b> {who[b.fromId]?.name}</span><span className="text-sm">{inr(b._sum.confirmedValue ?? 0)} · {b._count} won</span></li>))}
            {!board.length && <li className="text-slate">No verified business yet.</li>}</ol>
          <h2 className="mt-6 text-lg">Referrals you gave</h2>
          <ul className="mt-2 space-y-1 text-sm">{given.map((r) => <li key={r.id} className="flex justify-between gap-2"><span>{r.prospect} → {who[r.toId]?.name}</span><span className="text-slate">{REF_STATUS[r.status]}</span></li>)}
            {!given.length && <li className="text-slate">None yet.</li>}</ul>
        </section>
      </div>
    </div>
  );
}
