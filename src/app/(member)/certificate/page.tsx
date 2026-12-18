// Member → Membership certificate. The issued certificate as an on-screen preview (same layout as the PDF, scaled,
// never squeezed to portrait), the official PDF to download or print, and its public verification link. Before a
// certificate exists, the page says what it is waiting for.
import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { CERT_STATE, certState, certificateDoc, eligibility, verifyUrl } from "@/lib/certificate-server";
import { certDate, validityLine } from "@/lib/pdf/certificate-pdf";
import { CertificateSheet } from "@/components/CertificateSheet";
import { Alert, ButtonLink, Icon, MemberPage, StatusPill, btnClass } from "@/design/ui";

export const metadata: Metadata = { title: "Membership certificate" };
export const dynamic = "force-dynamic";

export default async function MemberCertificate() {
  const m = await requireMember();
  const cur = await db.membershipCertificate.findUnique({ where: { current: m.id } });

  if (!cur) {
    const last = await db.membershipCertificate.findFirst({ where: { memberId: m.id }, orderBy: { createdAt: "desc" }, select: { status: true } });
    const e = m.role === "member" ? await eligibility(m.id) : null;
    const wait = last?.status === "REVOKED" ? { tone: "error" as const, title: "Your certificate was revoked", body: <>BECCI has revoked your membership certificate. <Link href="/support" className="font-medium text-text-accent hover:underline">Contact support</Link> if you have questions.</> }
      : m.status === "APPROVED" ? { tone: "info" as const, title: "Activate your membership to receive your certificate", body: <>Your application is approved. <Link href="/upgrade" className="font-medium text-text-accent hover:underline">Choose your plan and pay</Link>; your certificate is issued once the payment is confirmed.</> }
      : m.status === "ACTIVE" && e && !e.ok && e.code === "awaiting_confirmation" ? { tone: "info" as const, title: "Your payment is being confirmed", body: <>Your online payment has been received. The BECCI Secretariat confirms it, then your certificate is issued and emailed to you.</> }
      : m.status === "ACTIVE" && e?.ok ? { tone: "info" as const, title: "Your certificate is being prepared", body: <>Your membership is active and confirmed. Your certificate will be issued shortly and emailed to you.</> }
      : m.status === "ACTIVE" ? { tone: "info" as const, title: "Your certificate is waiting for payment confirmation", body: <>The certificate is issued once your membership payment is confirmed. <Link href="/support" className="font-medium text-text-accent hover:underline">Contact support</Link> if you have already paid.</> }
      : m.status === "EXPIRED" ? { tone: "warning" as const, title: "Your membership has expired", body: <><Link href="/upgrade" className="font-medium text-text-accent hover:underline">Renew your membership</Link> to receive a valid certificate.</> }
      : { tone: "info" as const, title: "Certificates are issued to active members", body: <>A certificate is issued after your application is approved and your membership payment is confirmed. <Link href="/upgrade" className="font-medium text-text-accent hover:underline">See membership plans</Link>.</> };
    return (
      <MemberPage crumb="Profile & membership" back="/profile" title="Membership certificate" lead="Your official BECCI Certificate of Membership, with a QR code anyone can scan to check it.">
        <div data-cert-state="none"><Alert tone={wait.tone} title={wait.title}>{wait.body}</Alert></div>
      </MemberPage>
    );
  }

  const member = await db.member.findUnique({ where: { id: m.id }, select: { status: true, validUntil: true } });
  const state = certState(cur, member);
  const st = CERT_STATE[state];
  const d = await certificateDoc(cur);
  const link = verifyUrl(cur.token);
  return (
    <MemberPage crumb="Profile & membership" back="/profile" title="Your membership certificate" wide
      lead="This is your official BECCI Certificate of Membership. Download the PDF to keep or print it; anyone can scan its QR code to check it against BECCI's records.">
      <div className="flex flex-col gap-6" data-cert-state={state}>
        {state !== "active" && <Alert tone="warning" title={st.label}>{state === "expired" ? <>Your membership has expired, so the certificate verifies as expired. <Link href="/upgrade" className="font-medium text-text-accent hover:underline">Renew</Link> to make it valid again.</> : "The certificate does not verify as valid while your membership is not active."}</Alert>}
        <div className="flex flex-wrap gap-3">
          <a href="/api/membership/certificate" download className={btnClass("primary")} data-cert-download><Icon name="download" size={18} />Download PDF</a>
          <a href="/api/membership/certificate?inline=1" target="_blank" rel="noopener" className={btnClass("secondary")}><Icon name="file-text" size={18} />Open to print</a>
          <ButtonLink href={link.replace(/^https?:\/\/[^/]+/, "")} variant="ghost" icon="arrow-right" target="_blank" rel="noopener">Verification page</ButtonLink>
        </div>
        {/* The preview keeps the certificate's landscape proportions; on a phone it scrolls sideways at a readable size. */}
        <div className="-mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0" role="region" aria-label="Certificate preview (scrolls sideways on small screens)" tabIndex={0}>
          <div className="min-w-[640px] max-w-[1040px]"><CertificateSheet d={d} /></div>
        </div>
        <p className="t-caption text-text-secondary sm:hidden">Scroll sideways to see the whole certificate, or download the PDF.</p>
        <dl className="grid overflow-hidden rounded-ds-md border border-border-default bg-border-default gap-px sm:grid-cols-2 lg:grid-cols-3" data-cert-facts>
          {([["Certificate no.", cur.certNo], ["Membership ID", cur.memberNo], ["Membership category", cur.category], ["Date of issue", certDate(cur.issuedOn)], ["Membership validity", validityLine(d)],
            ["Status", <StatusPill key="s" tone={st.tone}>{st.label}</StatusPill>]] as [string, ReactNode][]).map(([k, v]) => (
            <div key={k} className="flex flex-col gap-1 bg-bg-surface px-4 py-3"><dt className="t-caption text-text-secondary">{k}</dt><dd className="t-body-m text-text-primary">{v}</dd></div>))}
        </dl>
        <div className="flex flex-col gap-1.5 rounded-ds-md border border-border-default bg-bg-surface px-4 py-3">
          <p className="t-label-m text-text-primary">Verification link</p>
          <p className="t-body-s break-all text-text-secondary" data-verify-link>{link}</p>
          <p className="t-caption text-text-secondary">Share this link (or the QR code on the certificate) with anyone who needs to check your membership. It shows only what is printed on the certificate and its live status.</p>
        </div>
        {cur.deliveryStatus === "sent" && cur.deliveredAt && <p className="t-caption text-text-secondary">A copy was emailed to your registered email address on {certDate(cur.deliveredAt)}.</p>}
      </div>
    </MemberPage>
  );
}
