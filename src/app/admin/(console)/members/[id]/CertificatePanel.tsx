// Member record → Membership → Certificate. Approval, payment and certificate status side by side, the actions an
// officer may take (each asks first), and the issuance history. Revoked and replaced certificates stay on record.
import type { ReactNode } from "react";
import { db } from "@/lib/db";
import { canAct } from "@/lib/admin-roles";
import { membershipOf } from "@/lib/admin-data";
import { people } from "@/lib/people";
import { when } from "@/lib/format";
import { CERT_STATE, DELIVERY, certState, eligibility, verifyUrl } from "@/lib/certificate-server";
import { ConfirmSubmit } from "@/design/ConfirmSubmit";
import { Alert, Icon, StatusPill, btnClass, inputClass } from "@/design/ui";
import { certificateAction } from "../../certificates/actions";

const MSG: Record<string, { tone: "success" | "error" | "warning" | "info"; text: string }> = {
  issued: { tone: "success", text: "Certificate issued. It is being emailed to the member with the PDF attached; the delivery status updates below." },
  exists: { tone: "info", text: "A certificate was already issued. Nothing new was created." },
  ineligible: { tone: "error", text: "Not issued: the membership does not meet the conditions shown below." },
  confirmed: { tone: "success", text: "Payment confirmed." },
  confirmed_issued: { tone: "success", text: "Payment confirmed and the certificate issued. It is being emailed to the member." },
  sent: { tone: "success", text: "Certificate emailed again." },
  sendfailed: { tone: "error", text: "The email could not be sent. The certificate is still issued; try again later." },
  notsent: { tone: "warning", text: "The email was not sent (email is not configured or the address is suppressed). The certificate is still issued." },
  revoked: { tone: "success", text: "Certificate revoked. Its verification page now shows it as revoked." },
  reissued: { tone: "success", text: "Certificate reissued with a new number and verification link. The previous one now verifies as replaced." },
  reason: { tone: "error", text: "Give a reason of at least 5 characters." },
  denied: { tone: "error", text: "Only a Super admin or a Membership officer can revoke or reissue a certificate." },
  notcurrent: { tone: "error", text: "That certificate is no longer the current one." },
  notfound: { tone: "error", text: "Not found." },
};
const BASIS: Record<string, string> = { payment: "Confirmed payment", waiver: "Approved fee waiver" };
const day = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

export async function CertificatePanel({ memberId, adminRole, status, validUntil, msg }: { memberId: string; adminRole: string; status: string; validUntil: Date | null; msg?: string }) {
  const [certs, e] = await Promise.all([
    db.membershipCertificate.findMany({ where: { memberId }, orderBy: { createdAt: "desc" } }),
    eligibility(memberId, { ignoreCurrent: true }),
  ]);
  const cur = certs.find((c) => c.status === "ISSUED") ?? null;
  const pay = e.ok && e.basis === "payment" ? await db.payment.findUnique({ where: { id: e.paymentId }, select: { receiptNo: true, amount: true, method: true, confirmedAt: true, recordedBy: true } })
    : !e.ok && e.code === "awaiting_confirmation" && e.paymentId ? await db.payment.findUnique({ where: { id: e.paymentId }, select: { receiptNo: true, amount: true, method: true, confirmedAt: true, recordedBy: true } }) : null;
  const names = await people(certs.flatMap((c) => [c.issuedBy, c.revokedBy]).filter(Boolean));
  const ops = canAct(adminRole, "operations");
  const authority = adminRole === "super_admin" || adminRole === "membership_officer";
  const approval = membershipOf(status);
  const payment = e.ok ? (e.basis === "payment" ? { tone: "success" as const, text: `Confirmed · ${pay?.receiptNo ?? ""} · ₹${pay?.amount.toLocaleString("en-IN") ?? ""}` } : { tone: "info" as const, text: "Fee waived (approved waiver) — not a payment" })
    : e.code === "awaiting_confirmation" ? { tone: "warning" as const, text: `Received online · ${pay?.receiptNo ?? ""} · awaiting confirmation` }
    : { tone: "neutral" as const, text: "No confirmed payment" };
  const state = cur ? certState(cur, { status, validUntil }) : null;
  const certLabel = cur && state ? CERT_STATE[state] : { label: "Pending issuance", tone: "neutral" as const };
  const hidden = (op: string, extra: Record<string, string> = {}) => (<><input type="hidden" name="op" value={op} /><input type="hidden" name="memberId" value={memberId} />{Object.entries(extra).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}</>);
  const m = msg ? MSG[msg] : null;

  return (
    <section id="certificate" aria-labelledby="cert-h" className="flex flex-col gap-4 rounded-ds-lg border border-border-default bg-bg-surface p-5" data-cert-panel>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="cert-h" className="t-h3 flex items-center gap-2 text-text-primary"><Icon name="award" />Membership certificate</h2>
        <a href={`/api/certificates/preview?member=${memberId}`} target="_blank" rel="noopener" className={btnClass("ghost")}>Preview (specimen)</a>
      </div>
      {m && <Alert tone={m.tone} title={m.text} />}

      <dl className="grid overflow-hidden rounded-ds-md border border-border-default bg-border-default gap-px sm:grid-cols-2 xl:grid-cols-4">
        {([["Approval", <StatusPill key="a" tone={approval.tone}>{approval.label}</StatusPill>], ["Payment", <StatusPill key="p" tone={payment.tone}>{payment.text}</StatusPill>],
          ["Certificate", <StatusPill key="c" tone={certLabel.tone}>{cur ? `${certLabel.label} · Issued` : certLabel.label}</StatusPill>],
          ["Email", cur ? <StatusPill key="d" tone={DELIVERY[cur.deliveryStatus]?.tone ?? "neutral"}>{DELIVERY[cur.deliveryStatus]?.label ?? cur.deliveryStatus}{cur.sendCount > 1 ? ` · sent ${cur.sendCount}×` : ""}</StatusPill> : <span className="t-body-s text-text-secondary">—</span>]] as [string, ReactNode][]).map(([k, v]) => (
          <div key={k} className="flex flex-col gap-1.5 bg-bg-surface px-4 py-3"><dt className="t-caption text-text-secondary">{k}</dt><dd data-cert-status={k.toLowerCase()}>{v}</dd></div>))}
      </dl>

      {cur ? (
        <div className="flex flex-col gap-4">
          <p className="t-body-s text-text-secondary">
            <b className="text-text-primary" data-cert-no>{cur.certNo}</b> · issued {when(cur.issuedOn)} by {names[cur.issuedBy]?.name ?? "the system"} · basis: {BASIS[cur.basis] ?? cur.basis}
            {cur.deliveryDetail && <> · <span className="text-status-error">{cur.deliveryDetail}</span></>}
            {cur.deliveredAt && <> · emailed {when(cur.deliveredAt)}</>}
          </p>
          <div className="flex flex-wrap gap-3">
            <a href={`/api/certificates/${cur.id}/pdf`} className={btnClass("secondary")} download data-cert-download>Download PDF</a>
            <a href={`/api/certificates/${cur.id}/pdf?inline=1`} target="_blank" rel="noopener" className={btnClass("ghost")}>Open / print</a>
            <a href={verifyUrl(cur.token).replace(/^https?:\/\/[^/]+/, "")} target="_blank" rel="noopener" className={btnClass("ghost")}>Verification page</a>
            {ops && <form action={certificateAction}>{hidden("resend", { certId: cur.id })}
              <ConfirmSubmit variant="secondary" label="Resend email" title="Email the certificate again?" confirmLabel="Send email"
                body="The member's registered email address receives the certificate PDF and its verification link again. The certificate itself does not change." /></form>}
            {authority && <form action={certificateAction}>{hidden("reissue", { certId: cur.id })}
              <ConfirmSubmit variant="secondary" label="Reissue" title={`Reissue ${cur.certNo}?`} confirmLabel="Reissue certificate"
                body={<div className="flex flex-col gap-3">
                  <p>A new certificate with a new number and verification link is issued from the current membership record (for example after a name or category correction). The current one will verify as <b>replaced</b>.</p>
                  <label className="flex flex-col gap-1.5"><span className="t-label-m text-text-primary">Reason (kept in the audit log)</span><textarea name="reason" required minLength={5} maxLength={300} rows={2} className={inputClass(false)} /></label>
                  <label className="t-body-s flex items-center gap-2 text-text-primary"><input type="checkbox" name="email" value="1" defaultChecked className="size-5" />Email the new certificate to the member</label>
                </div>} /></form>}
            {authority && <form action={certificateAction}>{hidden("revoke", { certId: cur.id })}
              <ConfirmSubmit variant="danger" label="Revoke" title={`Revoke ${cur.certNo}?`} confirmLabel="Revoke certificate"
                body={<div className="flex flex-col gap-3">
                  <p>The verification page will show this certificate as <b>revoked</b> immediately. The membership itself is not changed. This cannot be undone; a new certificate can be issued afterwards if the member is eligible.</p>
                  <label className="flex flex-col gap-1.5"><span className="t-label-m text-text-primary">Reason (kept in the audit log)</span><textarea name="reason" required minLength={5} maxLength={300} rows={2} className={inputClass(false)} /></label>
                </div>} /></form>}
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="t-body-s text-text-secondary" data-cert-reason>{e.ok ? `Ready to issue on the basis of: ${BASIS[e.basis]}.` : e.reason}</p>
          <div className="flex flex-wrap gap-3">
            {ops && !e.ok && e.code === "awaiting_confirmation" && e.paymentId && <form action={certificateAction}>{hidden("confirm", { paymentId: e.paymentId })}
              <ConfirmSubmit label="Confirm payment" title="Confirm this online payment?" confirmLabel="Confirm payment"
                body={<p>Confirm that {pay?.receiptNo} (₹{pay?.amount.toLocaleString("en-IN")}) was received in BECCI&apos;s account. Confirming issues the certificate and emails it to the member. Your name is recorded against the confirmation.</p>} /></form>}
            {ops && e.ok && <form action={certificateAction}>{hidden("issue")}
              <ConfirmSubmit label="Generate certificate" title="Issue the membership certificate?" confirmLabel="Issue certificate"
                body={<p>A certificate with a unique number and verification link is created from the current membership record{BASIS[e.basis] ? ` (basis: ${BASIS[e.basis].toLowerCase()})` : ""} and emailed to the member. Check the specimen preview first if anything on the record has changed.</p>} /></form>}
          </div>
        </div>
      )}

      {certs.length > 0 && (
        <div className="overflow-x-auto">
          <h3 className="t-label-m mb-2 text-text-primary">Issuance history</h3>
          <table className="w-full min-w-[720px] t-body-s" data-cert-history>
            <thead className="t-caption text-left text-text-secondary"><tr><th className="py-2 pr-4 font-medium">Certificate no.</th><th className="py-2 pr-4 font-medium">Status</th><th className="py-2 pr-4 font-medium">Issued</th><th className="py-2 pr-4 font-medium">Email</th><th className="py-2 pr-4 font-medium">Notes</th><th className="py-2 font-medium"><span className="sr-only">PDF</span></th></tr></thead>
            <tbody>{certs.map((c) => (
              <tr key={c.id} className="border-t border-border-subtle align-top">
                <td className="py-2 pr-4 font-medium text-text-primary">{c.certNo}</td>
                <td className="py-2 pr-4"><StatusPill tone={c.status === "ISSUED" ? "success" : c.status === "REVOKED" ? "error" : "neutral"}>{c.status === "ISSUED" ? "Current" : c.status === "REVOKED" ? "Revoked" : "Replaced"}</StatusPill></td>
                <td className="py-2 pr-4">{day(c.issuedOn)} · {names[c.issuedBy]?.name ?? "System"}</td>
                <td className="py-2 pr-4">{DELIVERY[c.deliveryStatus]?.label ?? c.deliveryStatus}{c.sendCount ? ` (${c.sendCount})` : ""}</td>
                <td className="py-2 pr-4 text-text-secondary">{c.status === "REVOKED" ? `Revoked ${c.revokedAt ? day(c.revokedAt) : ""} by ${names[c.revokedBy]?.name ?? "admin"}: ${c.revokeReason}` : c.reissueReason ? `Reissue: ${c.reissueReason}` : ""}</td>
                <td className="py-2"><a href={`/api/certificates/${c.id}/pdf?inline=1`} target="_blank" rel="noopener" className="text-text-accent hover:underline">PDF</a></td>
              </tr>))}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}
