// Membership certificates: issuance queue (active memberships without a certificate, and why), issued certificates,
// failed deliveries, revoked certificates, and the wording/signatory/policy settings (Super admin edits).
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { canAct } from "@/lib/admin-roles";
import { memberWhere } from "@/lib/jurisdiction";
import { formatMemberNo } from "@/lib/membership";
import { when } from "@/lib/format";
import { CERT_STATE, DELIVERY, certConfig, certState, eligibility } from "@/lib/certificate-server";
import { AdminHeader } from "@/design/admin-shell";
import { QueueTabs, TD, TR, Table } from "@/design/admin-list";
import { Alert, EmptyState, KpiRow, StatusPill } from "@/design/ui";
import { ConfirmSubmit } from "@/design/ConfirmSubmit";
import { certificateAction } from "./actions";
import { SettingsForm } from "./SettingsForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Certificates" };
const Q = ["pending", "issued", "failed", "revoked", "settings"] as const;
const MSG: Record<string, [tone: "success" | "error" | "info" | "warning", text: string]> = {
  issued: ["success", "Certificate issued and queued for email."], exists: ["info", "A certificate was already issued."], ineligible: ["error", "Not issued: the membership does not meet the conditions."],
  confirmed: ["success", "Payment confirmed."], confirmed_issued: ["success", "Payment confirmed and the certificate issued."], sent: ["success", "Certificate emailed again."],
  sendfailed: ["error", "The email could not be sent. The certificate is still issued."], notsent: ["warning", "The email was not sent (email not configured or address suppressed)."], notfound: ["error", "Not found."],
};

export default async function CertificatesPage({ searchParams }: { searchParams: Promise<{ q?: string; msg?: string }> }) {
  const a = await requireAdmin("operations", "see", { scoped: true });
  const sp = await searchParams;
  const q = (Q as readonly string[]).includes(sp.q ?? "") ? sp.q! : "pending";
  const act = canAct(a.adminRole, "operations");
  const where = memberWhere(a.scope);
  const certWhere = a.scope.national ? {} : { memberId: { in: (await db.member.findMany({ where: { role: "member", ...where }, select: { id: true } })).map((m) => m.id) } };
  const [active, certs, cfg] = await Promise.all([
    db.member.findMany({ where: { role: "member", status: "ACTIVE", ...where }, select: { id: true, name: true, memberNo: true, status: true, validUntil: true, category: { select: { name: true } } }, orderBy: { memberSince: "desc" }, take: 500 }),
    db.membershipCertificate.findMany({ where: certWhere, orderBy: { createdAt: "desc" }, take: 1000 }),
    certConfig(),
  ]);
  const current = new Set(certs.filter((c) => c.status === "ISSUED").map((c) => c.memberId));
  const pending = await Promise.all(active.filter((m) => !current.has(m.id)).map(async (m) => ({ m, e: await eligibility(m.id) })));
  const members = new Map((await db.member.findMany({ where: { id: { in: [...new Set(certs.map((c) => c.memberId))] } }, select: { id: true, status: true, validUntil: true } })).map((m) => [m.id, m]));
  const issued = certs.filter((c) => c.status === "ISSUED");
  const failed = issued.filter((c) => c.deliveryStatus === "failed" || c.deliveryStatus === "skipped");
  const revoked = certs.filter((c) => c.status === "REVOKED");
  const awaiting = pending.filter((p) => !p.e.ok && p.e.code === "awaiting_confirmation");
  const msg = sp.msg ? MSG[sp.msg] : null;
  const tabs = [
    { label: "Pending issuance", href: "/admin/certificates?q=pending", active: q === "pending", count: pending.length },
    { label: "Issued", href: "/admin/certificates?q=issued", active: q === "issued", count: issued.length },
    { label: "Delivery failed", href: "/admin/certificates?q=failed", active: q === "failed", count: failed.length },
    { label: "Revoked", href: "/admin/certificates?q=revoked", active: q === "revoked", count: revoked.length },
    { label: "Settings", href: "/admin/certificates?q=settings", active: q === "settings" },
  ];
  const record = (id: string) => `/admin/members/${id}?tab=membership#certificate`;
  const hidden = (op: string, memberId: string, extra: Record<string, string> = {}) => <><input type="hidden" name="op" value={op} /><input type="hidden" name="memberId" value={memberId} /><input type="hidden" name="from" value="list" />{Object.entries(extra).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}</>;

  return (
    <>
      <AdminHeader title="Membership certificates" lead="A certificate is issued only for an active membership with a confirmed payment or an approved fee waiver. Each one has a unique number and a private verification link; the public page always reads the live record." />
      {msg && <Alert tone={msg[0]} title={msg[1]} className="mb-6" />}
      <KpiRow className="mb-6" items={[{ label: "Issued (current)", value: issued.length }, { label: "Pending issuance", value: pending.length }, { label: "Awaiting payment confirmation", value: awaiting.length }, { label: "Delivery failed", value: failed.length }, { label: "Revoked", value: revoked.length }]} />
      <div className="mb-6"><QueueTabs items={tabs} /></div>

      {q === "pending" && (pending.length ? (
        <Table head={["Member", "Membership no.", "Category", "Status", ""]} min={860}>
          {pending.map(({ m, e }) => (
            <tr key={m.id} className={TR} data-pending-row={m.id}>
              <td className={TD}><Link href={record(m.id)} className="font-medium text-text-accent hover:underline">{m.name}</Link></td>
              <td className={TD}>{formatMemberNo(m.memberNo) ?? "—"}</td>
              <td className={TD}>{m.category?.name ?? "—"}</td>
              <td className={TD}><span className="t-body-s text-text-secondary">{e.ok ? "Ready to issue" : e.reason}</span></td>
              <td className={TD}>
                {act && e.ok && <form action={certificateAction}>{hidden("issue", m.id)}<ConfirmSubmit variant="secondary" label="Generate" title={`Issue ${m.name}'s certificate?`} confirmLabel="Issue certificate" body="A certificate with a unique number and verification link is created from the current membership record and emailed to the member." /></form>}
                {act && !e.ok && e.code === "awaiting_confirmation" && e.paymentId && <Link href={record(m.id)} className="t-label-m text-text-accent hover:underline">Confirm payment →</Link>}
              </td>
            </tr>))}
        </Table>
      ) : <EmptyState icon="award" title="Nothing pending">Every active membership in your jurisdiction has a certificate.</EmptyState>)}

      {(q === "issued" || q === "failed" || q === "revoked") && (() => {
        const rows = q === "issued" ? issued : q === "failed" ? failed : revoked;
        if (!rows.length) return <EmptyState icon="award" title={q === "failed" ? "No failed deliveries" : q === "revoked" ? "No revoked certificates" : "No certificates issued yet"} />;
        return (
          <Table head={["Certificate no.", "Member", "Category", "Issued", "Status", "Email", ""]} min={1000}>
            {rows.map((c) => {
              const st = CERT_STATE[certState(c, members.get(c.memberId) ?? null)];
              return (
                <tr key={c.id} className={TR} data-cert-row={c.certNo}>
                  <td className={TD}><span className="font-medium">{c.certNo}</span></td>
                  <td className={TD}><Link href={record(c.memberId)} className="text-text-accent hover:underline">{c.name}</Link><div className="t-caption text-text-secondary">{c.memberNo}</div></td>
                  <td className={TD}>{c.category}</td>
                  <td className={TD}>{when(c.issuedOn)}</td>
                  <td className={TD}><StatusPill tone={st.tone}>{st.label}</StatusPill>{c.status === "REVOKED" && <div className="t-caption mt-1 text-text-secondary">{c.revokeReason}</div>}</td>
                  <td className={TD}><StatusPill tone={DELIVERY[c.deliveryStatus]?.tone ?? "neutral"}>{DELIVERY[c.deliveryStatus]?.label ?? c.deliveryStatus}</StatusPill>{c.deliveryDetail && <div className="t-caption mt-1 text-text-secondary">{c.deliveryDetail}</div>}</td>
                  <td className={TD}>
                    <div className="flex flex-wrap items-center gap-3">
                      <a href={`/api/certificates/${c.id}/pdf?inline=1`} target="_blank" rel="noopener" className="t-label-m text-text-accent hover:underline">PDF</a>
                      {act && c.status === "ISSUED" && <form action={certificateAction}>{hidden("resend", c.memberId, { certId: c.id })}<ConfirmSubmit variant="ghost" label="Resend" title="Email the certificate again?" confirmLabel="Send email" body={`${c.name}'s registered email address receives ${c.certNo} and its verification link again.`} /></form>}
                    </div>
                  </td>
                </tr>);
            })}
          </Table>);
      })()}

      {q === "settings" && (
        <div className="max-w-3xl">
          <SettingsForm edit={canAct(a.adminRole, "admins")} init={{ heading: cfg.heading, declaration: cfg.declaration, recognition: cfg.recognition, validityStatement: cfg.validityStatement, signatoryName: cfg.signatoryName, signatoryTitle: cfg.signatoryTitle, autoIssueOnline: cfg.autoIssueOnline, issueOnWaiver: cfg.issueOnWaiver, autoEmail: cfg.autoEmail }} />
        </div>
      )}
    </>
  );
}
