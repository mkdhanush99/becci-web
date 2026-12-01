import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { fmtMemberId, parseRenewalReq, parseValidUntil } from "@/lib/membership";
import { activateOrRenewMember, decideRenewalRequest, recordSecretariatPayment, setMembershipState } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Membership Management · Admin" };

export default async function AdminMembershipPage() {
  await requireAdmin();

  const [members, renewalPosts, statusCounts] = await Promise.all([
    db.member.findMany({
      where: { role: "member" },
      include: { category: true },
      orderBy: [{ createdAt: "desc" }],
      take: 60,
    }),
    db.post.findMany({ where: { kind: "RENEWAL_REQ" }, orderBy: { createdAt: "desc" }, take: 30 }),
    db.member.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);

  const openRenewals = renewalPosts
    .map((p) => ({ id: p.id, req: parseRenewalReq(p.body) }))
    .filter((x): x is { id: number; req: NonNullable<ReturnType<typeof parseRenewalReq>> } => Boolean(x.req && x.req.status === "OPEN"));

  const activeCount = statusCounts.find((s) => s.status === "ACTIVE")?._count._all ?? 0;
  const approvedCount = statusCounts.find((s) => s.status === "APPROVED")?._count._all ?? 0;
  const expiredCount = statusCounts.find((s) => s.status === "EXPIRED")?._count._all ?? 0;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy">Membership Management</h1>
          <p className="mt-1 text-sm text-slate">
            Activate approved members, assign Membership IDs, record secretariat payments, and manage renewals.
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/admin/categories" className="btn-ghost text-sm">Categories &amp; fees</Link>
          <Link href="/admin" className="btn-ghost text-sm">Applications</Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card">
          <p className="text-xs uppercase text-slate">Active Members</p>
          <p className="mt-1 text-2xl font-bold text-navy">{activeCount}</p>
        </div>
        <div className="card">
          <p className="text-xs uppercase text-slate">Approved (Awaiting Activation)</p>
          <p className="mt-1 text-2xl font-bold text-navy">{approvedCount}</p>
        </div>
        <div className="card">
          <p className="text-xs uppercase text-slate">Expired</p>
          <p className="mt-1 text-2xl font-bold text-navy">{expiredCount}</p>
        </div>
        <div className="card">
          <p className="text-xs uppercase text-slate">Open Renewal Requests</p>
          <p className="mt-1 text-2xl font-bold text-navy">{openRenewals.length}</p>
        </div>
      </div>

      {openRenewals.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-navy">Pending Renewal Requests ({openRenewals.length})</h2>
          {openRenewals.map(({ id, req }) => (
            <div key={id} className="card flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-semibold text-navy">{req.memberName}</p>
                {req.note && <p className="text-sm text-slate">{req.note}</p>}
              </div>
              <form action={decideRenewalRequest} className="flex gap-2">
                <input type="hidden" name="postId" value={id} />
                <button name="decision" value="APPROVED" className="btn text-sm">Approve (+1 yr)</button>
                <button name="decision" value="REJECTED" className="btn-ghost text-sm">Reject</button>
              </form>
            </div>
          ))}
        </section>
      )}

      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-navy">Members ({members.length})</h2>
        <div className="space-y-3">
          {members.map((m) => {
            const validUntil = parseValidUntil(m.data);
            return (
              <div key={m.id} data-member-id={m.id} className="card space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-navy">{m.name}</span>
                      <span className="pill">{m.status}</span>
                      <span className="font-mono text-xs text-slate">{fmtMemberId(m.memberNo)}</span>
                    </div>
                    <p className="text-xs text-slate">
                      {m.category ? `${m.category.name} (₹${m.category.fee.toLocaleString("en-IN")})` : "No tier"}
                      {validUntil ? ` · Valid until ${validUntil}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <form action={activateOrRenewMember}>
                      <input type="hidden" name="memberId" value={m.id} />
                      <button className="btn text-sm">{m.status === "ACTIVE" ? "Renew (+1 yr)" : "Activate & issue ID"}</button>
                    </form>
                    <form action={setMembershipState} className="flex gap-1">
                      <input type="hidden" name="memberId" value={m.id} />
                      {m.status !== "HOLD" && (
                        <button name="status" value="HOLD" className="btn-ghost text-sm">Suspend</button>
                      )}
                      {m.status !== "EXPIRED" && (
                        <button name="status" value="EXPIRED" className="btn-ghost text-sm">Mark expired</button>
                      )}
                    </form>
                  </div>
                </div>
                <form action={recordSecretariatPayment} className="flex flex-wrap items-center gap-2 border-t border-mist pt-2">
                  <input type="hidden" name="memberId" value={m.id} />
                  <input name="amount" type="number" min="1" placeholder="Amount ₹" required className="field w-28 text-sm" />
                  <input name="reference" placeholder="Receipt / UTR ref" className="field w-40 text-sm" />
                  <input name="mode" placeholder="Mode (NEFT/UPI)" defaultValue="UPI / NEFT" className="field w-32 text-sm" />
                  <button className="btn-ghost text-sm">Record payment</button>
                </form>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
