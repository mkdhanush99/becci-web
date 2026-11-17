import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
import { randomBytes } from "node:crypto";
import { can, requireMember } from "@/lib/auth";
import { db } from "@/lib/db";

async function invite(fd: FormData) {
  "use server";
  const m = await requireMember();
  if (!can(m, "invite")) return;
  const name = String(fd.get("name") || "").trim().slice(0, 100);
  const mobile = String(fd.get("mobile") || "").replace(/\D/g, "").slice(-10);
  if (!name || !/^[6-9]\d{9}$/.test(mobile) || mobile === m.mobile) return; // no self-invites
  if (await db.member.findFirst({ where: { mobile, status: { notIn: ["OTP_PENDING", "DRAFT"] } } })) return; // already a member
  const today = await db.invitation.count({ where: { inviterId: m.id, createdAt: { gt: new Date(Date.now() - 86400_000) } } });
  if (today >= 20) return;
  await db.invitation.upsert({ where: { inviterId_mobile: { inviterId: m.id, mobile } }, update: { name }, create: { inviterId: m.id, name, mobile, token: randomBytes(9).toString("base64url") } });
  revalidatePath("/app/invite");
}

const STAGE = (s?: string) => !s ? 0 : s === "OTP_PENDING" ? 1 : ["ACTIVE"].includes(s) ? 4 : ["APPROVED"].includes(s) ? 3 : ["REJECTED", "CANCELLED"].includes(s) ? -1 : 2;
const STAGES = ["Invited", "Applied", "OTP done", "Approved", "Activated"];

export default async function Invite() {
  const m = await requireMember();
  if (!can(m, "invite")) notFound();
  const invites = await db.invitation.findMany({ where: { inviterId: m.id }, orderBy: { createdAt: "desc" } });
  const joined = await db.member.findMany({ where: { invitedBy: { in: invites.map((i) => i.token) } }, select: { invitedBy: true, status: true } });
  const st = Object.fromEntries(joined.map((j) => [j.invitedBy, j.status]));
  const rows = invites.map((i) => ({ ...i, stage: STAGE(st[i.token]) }));
  const count = (n: number) => rows.filter((r) => r.stage >= n).length;
  const activated = count(4);
  const site = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  return (
    <div className="space-y-6">
      <h1 className="text-2xl">Invite an OBC/BC member</h1>
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[["Invitations", rows.length], ["Applications", count(1)], ["Approved", count(3)], ["Activated", activated], ["Conversion", rows.length ? `${Math.round((activated / rows.length) * 100)}%` : "—"]].map(([l, v]) => (
          <div key={l} className="card text-center"><p className="font-display text-3xl font-extrabold text-navy">{v}</p><p className="text-xs text-slate">{l}</p></div>))}
      </section>
      <p className="text-sm text-slate">Only approved and activated members count as successful invitations. This is separate from Business Networking referrals.</p>
      <form action={invite} className="card grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <input name="name" required placeholder="Their name" className="field" />
        <input name="mobile" required inputMode="numeric" pattern="[6-9][0-9]{9}" maxLength={10} placeholder="Their mobile" className="field" />
        <button className="btn">Create invite</button>
      </form>
      <section className="card">
        <h2 className="text-lg">Your invitations</h2>
        <ul className="mt-3 divide-y divide-mist">
          {rows.map((r) => {
            const link = `${site}/join?ref=${r.token}`;
            const wa = `https://wa.me/91${r.mobile}?text=${encodeURIComponent(`Namaste ${r.name}, I'd like to invite you to join BECCI — the chamber for OBC/BC entrepreneurs. Apply here: ${link}`)}`;
            return (
              <li key={r.id} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold">{r.name} <span className="text-sm font-normal text-slate">••••{r.mobile.slice(-4)}</span></p>
                  <span className={`pill ${r.stage === 4 ? "bg-teal/10 text-teal" : r.stage < 0 ? "bg-mist text-slate" : ""}`}>{r.stage < 0 ? "Not approved" : STAGES[r.stage]}</span>
                </div>
                <div className="mt-2 flex flex-wrap gap-2 text-sm">
                  <a href={wa} target="_blank" rel="noreferrer" className="btn-teal text-sm">Share on WhatsApp</a>
                  <input readOnly value={link} className="field max-w-md text-xs" aria-label="Invitation link" />
                </div>
              </li>);
          })}
          {!rows.length && <li className="py-6 text-center text-slate">No invitations yet.</li>}
        </ul>
      </section>
    </div>
  );
}
