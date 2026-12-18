import { notFound } from "next/navigation";
import { can, requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { people } from "@/lib/people";
import { decideContact } from "../contactActions";
import { formatMemberNo } from "@/lib/member-no";

export default async function Requests() {
  const m = await requireMember();
  if (!can(m, "directory")) notFound();
  const list = await db.contactRequest.findMany({ where: { toId: m.id, status: { in: ["pending", "approved"] }, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" } });
  const who = await people(list.map((r) => r.fromId));
  return (
    <div className="card">
      <h1 className="text-2xl">Contact requests</h1>
      <p className="mt-1 text-sm text-slate">Members asking to see your contact details. Approving shares only the channels you set to “after approval”.</p>
      <ul className="mt-4 divide-y divide-mist">
        {list.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div><p className="font-semibold">{who[r.fromId]?.name} <span className="text-sm font-normal text-slate">{formatMemberNo(who[r.fromId]?.memberNo)} {who[r.fromId]?.business}</span></p>
              <p className="text-xs text-stone">{r.status === "approved" ? `Approved · until ${r.expiresAt.toLocaleDateString("en-IN")}` : `Requested ${r.createdAt.toLocaleDateString("en-IN")}`}</p></div>
            <div className="flex gap-2">
              {r.status === "pending" ? <>
                <form action={decideContact.bind(null, "approved")}><input type="hidden" name="id" value={r.id} /><button className="btn text-sm">Approve</button></form>
                <form action={decideContact.bind(null, "rejected")}><input type="hidden" name="id" value={r.id} /><button className="btn-ghost text-sm">Reject</button></form>
                <form action={decideContact.bind(null, "blocked")}><input type="hidden" name="id" value={r.id} /><button className="px-2 text-sm text-red-800">Block</button></form>
              </> : <form action={decideContact.bind(null, "revoked")}><input type="hidden" name="id" value={r.id} /><button className="btn-ghost text-sm">Revoke</button></form>}
            </div>
          </li>))}
        {!list.length && <li className="py-6 text-center text-slate">No requests.</li>}
      </ul>
    </div>
  );
}
