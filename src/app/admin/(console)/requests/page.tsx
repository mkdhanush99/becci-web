import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { resolveDataRequest, resolveRecoveryRequest } from "./actions";
import { day } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Account & Data Requests · Admin" };

export default async function AdminRequestsPage() {
  await requireAdmin();
  const [recovery, dataReqs] = await Promise.all([
    db.recoveryRequest.findMany({ orderBy: [{ status: "asc" }, { createdAt: "desc" }], take: 50 }),
    db.dataRequest.findMany({ orderBy: [{ status: "asc" }, { createdAt: "desc" }], take: 50 }),
  ]);

  const memberIds = [...new Set(dataReqs.map((d) => d.memberId))];
  const members = memberIds.length
    ? await db.member.findMany({ where: { id: { in: memberIds } }, select: { id: true, name: true, status: true } })
    : [];
  const mMap = new Map(members.map((m) => [m.id, m]));

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-navy">Account Recovery &amp; Data Requests</h1>
        <p className="mt-1 text-sm text-slate">
          Review member mobile-recovery requests and deactivate/delete requests. None are resolved automatically.
        </p>
      </div>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-navy">Account Recovery Requests ({recovery.length})</h2>
        {recovery.length === 0 ? (
          <div className="card text-sm text-slate">No account recovery requests yet.</div>
        ) : (
          <div className="space-y-3">
            {recovery.map((r) => (
              <div key={r.id} className="card flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-navy">{r.name}</span>
                    <span className="rounded bg-slate/10 px-2 py-0.5 text-xs font-medium text-navy">{r.status}</span>
                    {r.regId && <span className="font-mono text-xs text-slate">{r.regId}</span>}
                  </div>
                  <p className="text-sm text-slate">
                    Old mobile: <span className="font-mono">{r.oldMobile}</span> → New mobile: <span className="font-mono">{r.newMobile}</span>
                    {r.email ? ` · ${r.email}` : ""}
                  </p>
                  {r.note && <p className="text-xs text-slate">Officer note: {r.note}</p>}
                </div>
                {r.status === "OPEN" && (
                  <form action={resolveRecoveryRequest} className="flex flex-wrap items-center gap-2">
                    <input type="hidden" name="id" value={r.id} />
                    <input name="note" placeholder="Officer note" className="field w-44 text-sm" />
                    <button name="status" value="RESOLVED" className="btn text-sm">Resolve</button>
                    <button name="status" value="REJECTED" className="btn-ghost text-sm">Reject</button>
                  </form>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-navy">Deactivate &amp; Delete Requests ({dataReqs.length})</h2>
        {dataReqs.length === 0 ? (
          <div className="card text-sm text-slate">No deactivate or delete requests yet.</div>
        ) : (
          <div className="space-y-3">
            {dataReqs.map((d) => {
              const m = mMap.get(d.memberId);
              return (
                <div key={d.id} className="card flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-navy">{m?.name ?? d.memberId}</span>
                      <span className="rounded bg-slate/10 px-2 py-0.5 text-xs font-medium text-navy">{d.kind}</span>
                      <span className="rounded bg-slate/10 px-2 py-0.5 text-xs font-medium text-navy">{d.status}</span>
                    </div>
                    {d.reason && <p className="text-sm text-slate">Reason: {d.reason}</p>}
                    <p className="text-xs text-slate">Submitted {day(d.createdAt)}</p>
                  </div>
                  {d.status === "OPEN" && (
                    <form action={resolveDataRequest} className="flex flex-wrap items-center gap-2">
                      <input type="hidden" name="id" value={d.id} />
                      <button name="status" value="DONE" className="btn text-sm">Mark done</button>
                      <button name="status" value="REJECTED" className="btn-ghost text-sm">Reject</button>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
