// Verification centre (admin): queue of member requests to verify a business registration, oldest first.
// Plus the standalone register lookup (IDSpay) for officers.
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { canAct } from "@/lib/admin-roles";
import { V_STATUS, V_TONE, label, type VStatus } from "@/lib/verification";
import { ago, day, when } from "@/lib/format";
import { AdminHeader } from "@/design/admin-shell";
import { QueueTabs, TD, TR, Table } from "@/design/admin-list";
import { EmptyState, KpiRow, StatusPill } from "@/design/ui";
import VerifyCheck from "@/components/VerifyCheck";

export const dynamic = "force-dynamic";
export const metadata = { title: "Verification centre" };

const TABS: [string, string, VStatus[]][] = [["", "Waiting", ["submitted"]], ["reupload", "New document asked", ["reupload"]], ["approved", "Verified", ["approved"]], ["closed", "Rejected and withdrawn", ["rejected", "revoked", "withdrawn"]]];

export default async function Verify({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const a = await requireAdmin("operations", "see");
  const q = (await searchParams).q ?? "";
  const tab = TABS.find(([k]) => k === q) ?? TABS[0];
  const [rows, counts, decided30, recent] = await Promise.all([
    db.verificationRequest.findMany({ where: { status: { in: tab[2] } }, orderBy: { createdAt: tab[0] === "" ? "asc" : "desc" }, take: 200 }),
    db.verificationRequest.groupBy({ by: ["status"], _count: true }),
    db.verificationRequest.findMany({ where: { reviewedAt: { gt: new Date(Date.now() - 30 * 864e5) }, status: { not: "revoked" } }, select: { createdAt: true, reviewedAt: true } }),
    db.apiUsage.findMany({ where: { provider: "idspay" }, orderBy: { at: "desc" }, take: 10 }),
  ]);
  const n = (ss: VStatus[]) => counts.filter((c) => ss.includes(c.status as VStatus)).reduce((s, c) => s + c._count, 0);
  const [people, bizs] = await Promise.all([
    db.member.findMany({ where: { id: { in: rows.map((r) => r.memberId) } }, select: { id: true, name: true } }),
    db.business.findMany({ where: { id: { in: rows.map((r) => r.businessId) } }, select: { id: true, name: true } }),
  ]);
  const nameOf = new Map(people.map((p) => [p.id, p.name])), bizOf = new Map(bizs.map((b) => [b.id, b.name]));
  const oldest = n(["submitted"]) ? (await db.verificationRequest.findFirst({ where: { status: "submitted" }, orderBy: { createdAt: "asc" } }))?.createdAt : null;
  const hours = decided30.length ? Math.round(decided30.reduce((s, r) => s + (r.reviewedAt!.getTime() - r.createdAt.getTime()), 0) / decided30.length / 36e5) : 0;

  return (
    <>
      <AdminHeader title="Verification centre" lead="Members ask BECCI to verify a registration on their business. Compare the document with the number; a badge appears on the Passport only when you approve." />
      <KpiRow className="mb-6" items={[
        { label: "Waiting", value: n(["submitted"]), note: oldest ? `Oldest ${ago(oldest)}` : "Queue clear" },
        { label: "Verified badges", value: n(["approved"]) },
        { label: "Average time to decide (30 days)", value: hours, note: "hours" },
      ]} />
      <div className="mb-4"><QueueTabs items={TABS.map(([k, l, ss]) => ({ label: l, href: `/admin/verify${k ? `?q=${k}` : ""}`, active: tab[0] === k, count: n(ss) }))} /></div>
      {rows.length ? (
        <Table head={["Reference", "Member", "Business", "Registration", "Status", tab[0] === "" ? "Waiting" : "Updated"]} min={820}>
          {rows.map((r) => (
            <tr key={r.id} className={TR}>
              <td className={TD}><Link href={`/admin/verify/${r.id}`} className="t-label-m tabular-nums text-text-accent hover:underline">{r.ref}</Link></td>
              <td className={TD}>{nameOf.get(r.memberId) ?? "—"}</td>
              <td className={TD}>{bizOf.get(r.businessId) ?? "—"}</td>
              <td className={TD}>{label(r.kind)} <span className="font-mono text-[14px] text-text-secondary">{r.masked}</span></td>
              <td className={TD}><StatusPill tone={V_TONE[r.status as VStatus]}>{V_STATUS[r.status as VStatus]}</StatusPill></td>
              <td className={TD + " whitespace-nowrap"}>{tab[0] === "" ? ago(r.createdAt) : day(r.reviewedAt ?? r.updatedAt)}</td>
            </tr>
          ))}
        </Table>
      ) : <EmptyState icon="check-circle" title={tab[0] === "" ? "No requests waiting" : "Nothing here"}>{tab[0] === "" ? "New requests appear here, oldest first." : "No requests in this list."}</EmptyState>}

      {canAct(a.adminRole, "operations") && (
        <details className="mt-10 rounded-ds-lg border border-border-default bg-bg-surface p-5">
          <summary className="t-h3 cursor-pointer text-text-primary">Look up a number in the government register</summary>
          <p className="t-body-s mt-2 text-text-secondary">IDSpay {process.env.IDSPAY_ENV === "prod" ? "production" : "test (UAT)"} environment. Billed per lookup, cached 30 days. A lookup alone never gives a badge.</p>
          <div className="mt-4 grid gap-6 lg:grid-cols-3">
            <section><h3 className="t-label-m mb-2">Company (MCA) — CIN</h3><VerifyCheck kind="cin" /></section>
            <section><h3 className="t-label-m mb-2">GST — GSTIN</h3><VerifyCheck kind="gst" /></section>
            <section><h3 className="t-label-m mb-2">MSME — Udyam</h3><VerifyCheck kind="udyam" /></section>
          </div>
          <h3 className="t-label-m mt-6">Recent lookups</h3>
          <ul className="t-body-s mt-2 divide-y divide-border-subtle">{recent.map((r) => (
            <li key={r.id} className="flex flex-wrap justify-between gap-2 py-2"><span>{r.endpoint} · {r.key}</span><span className="text-text-secondary">{r.status} · ₹{(r.costPaise / 100).toFixed(2)} · {when(r.at)}</span></li>))}
            {!recent.length && <li className="py-2 text-text-secondary">No lookups yet.</li>}</ul>
        </details>
      )}
    </>
  );
}
