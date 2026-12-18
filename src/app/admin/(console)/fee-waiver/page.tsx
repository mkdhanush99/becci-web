// Initial membership fee waiver: the current policy (versioned, off until BECCI approves one), its history,
// and the report of every waiver applied. Waivers are recorded as waived, never as payments.
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { canAct } from "@/lib/admin-roles";
import { MODES, policyCategories } from "@/lib/fee-waiver";
import { day, when } from "@/lib/format";
import { AdminHeader } from "@/design/admin-shell";
import { TD, TR, Table } from "@/design/admin-list";
import { Alert, EmptyState, KpiRow, StatusPill, btnClass } from "@/design/ui";
import { PolicyForm } from "./PolicyForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Fee waiver" };
const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export default async function FeeWaiverPage() {
  const a = await requireAdmin("operations", "see");
  const edit = canAct(a.adminRole, "admins");
  const [versions, categories, waivers] = await Promise.all([
    db.feeWaiverPolicy.findMany({ orderBy: { version: "desc" }, take: 50 }),
    db.category.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, fee: true } }),
    db.feeWaiver.findMany({ orderBy: { appliedAt: "desc" }, take: 500 }),
  ]);
  const cur = versions[0] ?? null;
  const catName = new Map(categories.map((c) => [c.id, c.name]));
  const names = new Map((await db.member.findMany({ where: { id: { in: [...waivers.map((w) => w.memberId), ...versions.map((v) => v.createdBy)] } }, select: { id: true, name: true } })).map((m) => [m.id, m.name]));
  const describe = (p: NonNullable<typeof cur>) => `${MODES[p.mode as keyof typeof MODES] ?? p.mode}${p.mode === "percent" ? ` · ${p.value}%` : p.mode === "amount" ? ` · ${inr(p.value)}` : ""} · ${policyCategories(p).map((c) => catName.get(c) ?? `#${c}`).join(", ") || "no category"}${p.windowFrom || p.windowTo ? ` · applications ${p.windowFrom || "…"} to ${p.windowTo || "…"}` : ""}${p.cap ? ` · up to ${p.cap}` : ""}`;
  const total = waivers.reduce((n, w) => n + w.waived, 0);

  return (
    <>
      <AdminHeader title="Initial fee waiver" lead="A waiver of the joining fee, applied once per member when an officer activates the membership. It is recorded as waived — never as a payment or receipt."
        actions={waivers.length > 0 && <a href="/admin/fee-waiver/export" className={btnClass("secondary")} download>Download report (CSV)</a>} />
      {!cur ? <Alert tone="info" title="No waiver policy yet" className="mb-6">No amount or rule is set. Once BECCI approves a waiver, a Super admin records it here with the approval reference. Until then every joining fee is payable in full (or waived case by case with a recorded reason).</Alert>
        : <Alert tone={cur.enabled ? "success" : "warning"} title={cur.enabled ? `On · version ${cur.version}` : `Off · version ${cur.version}`} className="mb-6"><span data-policy-summary>{cur.title || "Untitled"} · {describe(cur)}{cur.approvalRef && ` · approved ${cur.approvedOn} (${cur.approvalRef})`}</span></Alert>}
      <KpiRow className="mb-8" items={[{ label: "Waivers applied", value: waivers.length }, { label: "Total waived", value: inr(total) }, { label: "Under the current version", value: cur ? waivers.filter((w) => w.source === "policy" && w.policyVersion === cur.version).length : 0, note: cur?.cap ? `limit ${cur.cap}` : undefined }]} />

      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section className="min-w-0">
          <h2 className="t-h3 mb-3 text-text-primary">Waivers applied</h2>
          {waivers.length ? (
            <Table head={["Member", "Category", "Joining fee", "Waived", "Payable", "Basis", "Applied"]} min={860}>
              {waivers.map((w) => (
                <tr key={w.id} className={TR} data-waiver={w.memberId}>
                  <td className={TD}><Link href={`/admin/members/${w.memberId}?tab=membership`} className="text-text-accent hover:underline">{names.get(w.memberId) ?? "Member"}</Link></td>
                  <td className={TD}>{catName.get(w.categoryId) ?? "—"}</td>
                  <td className={TD}>{inr(w.originalFee)}</td><td className={TD}>{inr(w.waived)}</td><td className={TD}>{inr(w.payable)}</td>
                  <td className={TD}>{w.source === "policy" ? <StatusPill tone="info">Policy v{w.policyVersion}</StatusPill> : <StatusPill tone="neutral">Case by case</StatusPill>}{w.reason && <span className="t-caption block text-text-secondary">{w.reason}</span>}</td>
                  <td className={TD + " whitespace-nowrap"}>{day(w.appliedAt)}<span className="t-caption block text-text-secondary">{names.get(w.appliedBy) ?? ""}</span></td>
                </tr>))}
            </Table>
          ) : <EmptyState icon="file-text" title="No waivers yet">Waivers appear here when an officer activates a membership with a waived joining fee.</EmptyState>}

          <h2 className="t-h3 mb-3 mt-10 text-text-primary">Policy history</h2>
          {versions.length ? <ol className="t-body-s flex flex-col gap-2" data-policy-history>{versions.map((v) => (
            <li key={v.id} className="rounded-ds-md border border-border-default bg-bg-surface p-3"><span className="t-label-m">Version {v.version} · {v.enabled ? "On" : "Off"}</span> · {v.title || "Untitled"} · {describe(v)}{v.approvalRef && <> · approval {v.approvalRef} ({v.approvedOn})</>}<span className="t-caption block text-text-secondary">Saved {when(v.createdAt)} by {names.get(v.createdBy) ?? "admin"}{v.note && ` · ${v.note}`}</span></li>))}</ol>
            : <p className="t-body-s text-text-secondary">No versions saved.</p>}
        </section>
        <aside>
          {edit ? <PolicyForm modes={MODES} categories={categories} init={cur && { ...cur, categories: policyCategories(cur) }} />
            : <p className="t-body-s rounded-ds-lg border border-border-default bg-bg-surface p-5 text-text-secondary">Only a Super admin can change the waiver policy.</p>}
        </aside>
      </div>
    </>
  );
}
