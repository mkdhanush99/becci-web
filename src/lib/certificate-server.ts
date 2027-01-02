import "server-only";
// Membership certificates: eligibility, issuance, delivery, revocation, reissue and public verification.
// Workflow and rules: docs/BECCI_CERTIFICATE_ISSUANCE_WORKFLOW.md. Summary:
//   • A certificate exists only for an ACTIVE, numbered membership with a confirmed basis: a confirmed payment
//     (recorded by the Secretariat, or a Cashfree-verified payment an admin has confirmed) or an approved full fee
//     waiver (if the policy allows). Registration, a started checkout, a failed payment or a payment-form submission
//     never issue one.
//   • One current certificate per member (unique `current` column): repeated webhooks, return-page reloads or double
//     clicks cannot create a second one. Each issue/revoke/reissue/confirm/resend is written to the audit log.
//   • Email delivery is separate from issuance: a failed email leaves the certificate issued (deliveryStatus "failed")
//     and an admin can resend. Duplicate emails are prevented by a per-send idempotency key.
//   • The public verification page reads the server record, so a revoked certificate stops verifying immediately.
import { randomBytes } from "node:crypto";
import { db } from "./db";
import { audit } from "./auth";
import { nextNumber } from "./counter";
import { formatMemberNo, istDay, today } from "./membership";
import { enqueue } from "./outbox";
import { notify } from "./people";
import { site } from "./events";
import { categoryItem, parseBiz } from "./business";
import { certDate, renderCertificatePdf, type CertificateDoc } from "./pdf/certificate-pdf";
import type { MembershipCertificate, Payment } from "@prisma/client";

export const CERT_PURPOSES = ["joining", "upgrade", "renewal"] as const;
export const verifyUrl = (token: string) => `${site()}/verify/certificate/${token}`;

export async function certConfig() {
  return db.certificateConfig.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });
}

/** A payment counts for a certificate once confirmed: recorded by the Secretariat (an admin), or an online payment an
 *  admin has confirmed (or the policy confirms Cashfree-verified payments automatically). Void payments never count. */
export function paymentConfirmed(p: Pick<Payment, "voidedAt" | "confirmedAt" | "recordedBy" | "method">, autoIssueOnline = false) {
  if (p.voidedAt) return false;
  if (p.confirmedAt) return true;
  if (p.recordedBy === "cashfree") return autoIssueOnline; // Cashfree-verified, awaiting an admin's confirmation
  return p.recordedBy !== ""; // recorded by an admin (rows from before confirmation was tracked)
}

export type Eligibility =
  | { ok: true; basis: "payment"; paymentId: string; waiverId?: undefined }
  | { ok: true; basis: "waiver"; waiverId: string; paymentId?: undefined }
  | { ok: false; reason: string; code: "not_member" | "not_active" | "no_number" | "awaiting_confirmation" | "no_basis" | "already_issued"; paymentId?: string };

/** Whether a member can be issued a certificate now, and on what basis. `ignoreCurrent` is used by reissue. */
export async function eligibility(memberId: string, opts: { ignoreCurrent?: boolean } = {}): Promise<Eligibility> {
  const m = await db.member.findUnique({ where: { id: memberId }, select: { role: true, status: true, memberNo: true, categoryId: true } });
  if (!m || m.role !== "member") return { ok: false, code: "not_member", reason: "Not a member record." };
  if (m.status !== "ACTIVE") return { ok: false, code: "not_active", reason: "The membership is not active. A certificate is issued only after approval, payment confirmation and activation." };
  if (!m.memberNo) return { ok: false, code: "no_number", reason: "No membership number has been issued yet." };
  if (!opts.ignoreCurrent && (await db.membershipCertificate.findUnique({ where: { current: memberId }, select: { id: true } }))) return { ok: false, code: "already_issued", reason: "A certificate has already been issued. Use resend or reissue." };
  const cfg = await certConfig();
  const pays = await db.payment.findMany({ where: { memberId, voidedAt: null, purpose: { in: [...CERT_PURPOSES] }, amount: { gt: 0 } }, orderBy: { paidOn: "desc" } });
  const confirmed = pays.find((p) => paymentConfirmed(p, cfg.autoIssueOnline));
  if (confirmed) return { ok: true, basis: "payment", paymentId: confirmed.id };
  const waiver = await db.feeWaiver.findUnique({ where: { memberId } });
  if (waiver && waiver.payable === 0 && cfg.issueOnWaiver) return { ok: true, basis: "waiver", waiverId: waiver.id };
  const pending = pays.find((p) => p.recordedBy === "cashfree" && !p.confirmedAt);
  if (pending) return { ok: false, code: "awaiting_confirmation", paymentId: pending.id, reason: "An online payment was received through Cashfree. An admin must confirm it before the certificate is issued." };
  if (waiver && waiver.payable === 0) return { ok: false, code: "no_basis", reason: "The fee was waived, but the certificate policy does not issue certificates on a waiver. Record a payment, or change the policy in Admin → Certificates → Settings." };
  return { ok: false, code: "no_basis", reason: "No confirmed payment or approved fee waiver is recorded for this membership." };
}

/** Business name for the certificate: only a business with a registration an officer has verified. */
const ROLE_BY_CONSTITUTION: Record<string, string> = {
  Proprietorship: "Proprietor", Partnership: "Partner", LLP: "Designated Partner", "One Person Company (OPC)": "Director",
  "Private limited company": "Director", "Public limited company": "Director", "Producer company": "Director",
  Cooperative: "Member", "Self-help group (SHG)": "Member", "Society / Trust": "Member",
};
/** The business printed on the certificate: the first verified business, else the primary one. Empty when the member has none. */
async function certBusiness(memberId: string): Promise<{ businessName: string; designation: string; businessDetails: string }> {
  const biz = await db.business.findMany({ where: { memberId, archivedAt: null }, orderBy: [{ primary: "desc" }, { createdAt: "asc" }], select: { name: true, data: true } });
  const pick = biz.find((b) => Object.values(parseBiz(b.data).regs ?? {}).some((r) => r.verified)) ?? biz[0];
  if (!pick?.name) return { businessName: "", designation: "", businessDetails: "" };
  const d = parseBiz(pick.data);
  const cat = d.categories?.[0] ? categoryItem(d.categories[0]) : "";
  const city = (d.locations ?? []).find((l) => l.city)?.city ?? "";
  const constitution = d.constitution && d.constitution !== "Other" ? d.constitution : "";
  return {
    businessName: pick.name,
    designation: constitution ? ROLE_BY_CONSTITUTION[constitution] ?? "" : "",
    businessDetails: [cat, constitution, city].filter(Boolean).join(" · "),
  };
}

const token = () => randomBytes(24).toString("base64url"); // 192 bits, 32 characters
const isUnique = (e: unknown) => (e as { code?: string })?.code === "P2002";

export type IssueResult = { ok: true; cert: MembershipCertificate; created: boolean } | { ok: false; reason: string };

/** Issue a certificate when the member is eligible. Idempotent: returns the current certificate if one exists. */
export async function issueCertificate(memberId: string, actorId: string, opts: { reissueOf?: MembershipCertificate; reason?: string; email?: boolean } = {}): Promise<IssueResult> {
  const existing = !opts.reissueOf && (await db.membershipCertificate.findUnique({ where: { current: memberId } }));
  if (existing) return { ok: true, cert: existing, created: false };
  const e = await eligibility(memberId, { ignoreCurrent: !!opts.reissueOf });
  if (!e.ok) return { ok: false, reason: e.reason };
  const m = await db.member.findUniqueOrThrow({ where: { id: memberId }, include: { category: { select: { name: true, term: true } } } });
  const now = new Date();
  const year = istDay(now).slice(0, 4);
  const certNo = `BECCI-CERT-${year}-${String(await nextNumber(`certificate-${year}`)).padStart(6, "0")}`;
  const lifetime = m.category?.term === "lifetime" && !m.validUntil;
  let cert: MembershipCertificate;
  try {
    const business = await certBusiness(memberId); // read before the transaction: inside it only tx may be used (lib/db.ts)
    cert = await db.$transaction(async (tx) => {
      if (opts.reissueOf) {
        // The old certificate stops being current and verifies as "replaced" from now on.
        const old = await tx.membershipCertificate.updateMany({ where: { id: opts.reissueOf.id, status: "ISSUED" }, data: { status: "SUPERSEDED", current: null } });
        if (old.count !== 1) throw new Error("not_current");
      }
      return tx.membershipCertificate.create({ data: {
        certNo, token: token(), memberId, current: memberId, memberNo: formatMemberNo(m.memberNo)!, name: m.name, category: m.category?.name ?? "Member",
        term: lifetime ? "lifetime" : "annual", ...business,
        issuedOn: now, validFrom: m.validFrom, validUntil: lifetime ? null : m.validUntil, basis: e.basis, paymentId: e.paymentId ?? null, waiverId: e.waiverId ?? null,
        issuedBy: actorId, reissueOf: opts.reissueOf?.id ?? null, reissueReason: opts.reason ?? "",
      } });
    });
  } catch (err) {
    if (isUnique(err)) { // a concurrent issue won the race: use its certificate
      const won = await db.membershipCertificate.findUnique({ where: { current: memberId } });
      if (won) return { ok: true, cert: won, created: false };
    }
    if ((err as Error).message === "not_current") return { ok: false, reason: "That certificate is no longer the current one." };
    throw err;
  }
  if (!m.certificateAt) await db.member.update({ where: { id: memberId }, data: { certificateAt: now } });
  await audit(actorId, opts.reissueOf ? "certificate:reissue" : "certificate:issue", memberId,
    `${cert.certNo} · ${e.basis === "payment" ? `payment ${e.paymentId}` : `fee waiver ${e.waiverId}`}${opts.reissueOf ? ` · replaces ${opts.reissueOf.certNo} · ${opts.reason ?? ""}` : ""}`);
  await notify(memberId, "Your membership certificate is ready", `Certificate ${cert.certNo}. Download it or share its verification link.`, "/certificate").catch(() => {});
  if (opts.email !== false && (await certConfig()).autoEmail) await queueDelivery(cert.id, actorId, false);
  return { ok: true, cert, created: true };
}

/** Called after activation, payment recording and payment confirmation. Issues when eligible; never throws. */
export async function maybeIssueCertificate(memberId: string, actorId: string) {
  try {
    if (await db.membershipCertificate.findUnique({ where: { current: memberId }, select: { id: true } })) return null;
    const e = await eligibility(memberId);
    if (!e.ok) return null;
    const r = await issueCertificate(memberId, actorId);
    return r.ok ? r.cert : null;
  } catch (err) {
    console.error("certificate: issue failed", (err as Error).message);
    return null;
  }
}

/** Admin confirmation of a Cashfree-verified payment (the trusted record already exists; this is the human check). */
export async function confirmPayment(paymentId: string, actorId: string) {
  const p = await db.payment.findUnique({ where: { id: paymentId } });
  if (!p || p.voidedAt) return { ok: false as const, reason: "Payment not found or void." };
  if (!p.confirmedAt) {
    const u = await db.payment.updateMany({ where: { id: paymentId, confirmedAt: null }, data: { confirmedAt: new Date(), confirmedBy: actorId } });
    if (u.count) await audit(actorId, "membership:payment_confirm", p.memberId, `${p.receiptNo} · ₹${p.amount.toLocaleString("en-IN")} · ${p.method}${p.reference ? ` ${p.reference}` : ""}`);
  }
  const cert = await maybeIssueCertificate(p.memberId, actorId);
  return { ok: true as const, cert };
}

export async function revokeCertificate(certId: string, actorId: string, reason: string) {
  const c = await db.membershipCertificate.findUnique({ where: { id: certId } });
  if (!c || c.status !== "ISSUED") return { ok: false as const, reason: "Only a current, issued certificate can be revoked." };
  await db.membershipCertificate.update({ where: { id: certId }, data: { status: "REVOKED", current: null, revokedAt: new Date(), revokedBy: actorId, revokeReason: reason } });
  await audit(actorId, "certificate:revoke", c.memberId, `${c.certNo} · ${reason}`);
  return { ok: true as const };
}

export async function reissueCertificate(certId: string, actorId: string, reason: string, email = true) {
  const c = await db.membershipCertificate.findUnique({ where: { id: certId } });
  if (!c || c.status !== "ISSUED") return { ok: false as const, reason: "Only the current certificate can be reissued." };
  return issueCertificate(c.memberId, actorId, { reissueOf: c, reason, email });
}

/* ---------------- PDF ---------------- */

export async function certificateDoc(c: MembershipCertificate, mark?: CertificateDoc["mark"]): Promise<CertificateDoc> {
  const cfg = await certConfig();
  return {
    certNo: c.certNo, verifyUrl: verifyUrl(c.token), name: c.name, memberNo: c.memberNo, category: c.category, term: c.term,
    designation: c.designation, businessName: c.businessName, businessDetails: c.businessDetails, issuedOn: c.issuedOn, validUntil: c.validUntil,
    heading: cfg.heading, declaration: cfg.declaration, recognition: cfg.recognition, validityStatement: cfg.validityStatement,
    signatoryName: cfg.signatoryName, signatoryTitle: cfg.signatoryTitle,
    mark: mark ?? (c.status === "REVOKED" ? { word: "REVOKED", note: `Revoked on ${certDate(c.revokedAt ?? new Date())}. This certificate is no longer valid.` }
      : c.status === "SUPERSEDED" ? { word: "REPLACED", note: "This certificate has been replaced by a reissued certificate and is no longer valid." } : null),
  };
}

export async function certificatePdf(c: MembershipCertificate) {
  return renderCertificatePdf(await certificateDoc(c));
}

/** Specimen of the certificate a member would receive now (admin preview before issuing). Clearly marked. */
export async function specimenPdf(memberId: string) {
  const m = await db.member.findUnique({ where: { id: memberId }, include: { category: { select: { name: true, term: true } } } });
  if (!m) return null;
  const fake = {
    certNo: "BECCI-CERT-PREVIEW", token: "preview-not-issued", name: m.name, memberNo: formatMemberNo(m.memberNo) ?? "Not yet issued", category: m.category?.name ?? "Not chosen",
    term: m.category?.term === "lifetime" && !m.validUntil ? "lifetime" : "annual", ...(await certBusiness(memberId)),
    issuedOn: new Date(), validUntil: m.validUntil, status: "ISSUED",
  } as MembershipCertificate;
  return renderCertificatePdf(await certificateDoc(fake, { word: "SPECIMEN", note: "PREVIEW — not issued and not valid. Issue the certificate to create the official document." }));
}

export const pdfFilename = (c: { certNo: string }) => `BECCI-Membership-Certificate-${c.certNo}.pdf`;

/* ---------------- Email delivery ---------------- */

async function queueDelivery(certId: string, actorId: string, resend: boolean) {
  const c = await db.membershipCertificate.findUnique({ where: { id: certId }, select: { sendCount: true } });
  if (c) await enqueue({ kind: "certificate", certId, actorId, resend, attempt: resend ? c.sendCount + 1 : 1 });
}

/** Email the certificate (PDF attached). The certificate stays issued whatever the outcome; status is recorded. */
export async function deliverCertificate(certId: string, actorId: string, opts: { resend?: boolean; attempt?: number; retry?: boolean } = {}) {
  const c = await db.membershipCertificate.findUnique({ where: { id: certId } });
  if (!c || c.status !== "ISSUED") return { status: "skipped" as const };
  const m = await db.member.findUnique({ where: { id: c.memberId }, select: { id: true, name: true, email: true } });
  if (!m) return { status: "skipped" as const };
  const attempt = opts.attempt ?? (opts.resend ? c.sendCount + 1 : 1);
  if (!opts.resend && !opts.retry && c.sendCount > 0) return { status: "duplicate" as const };
  const { sendNow } = await import("./email/send");
  let r: { status: string };
  try {
    const pdf = Buffer.from(await certificatePdf(c));
    r = await sendNow("certificate", { email: m.email, name: m.name, memberId: m.id },
      { name: m.name, certNo: c.certNo, memberNo: c.memberNo, category: c.category, verifyUrl: verifyUrl(c.token) },
      { idem: `certificate:${c.id}:${attempt}`, entity: `certificate:${c.certNo}`, attachments: [{ filename: pdfFilename(c), content: pdf }], urgent: true, retry: opts.retry });
  } catch (e) {
    r = { status: "failed" };
    console.error("certificate: render or send failed", (e as Error).message);
  }
  const status = r.status === "sent" ? "sent" : r.status === "duplicate" ? c.deliveryStatus : r.status === "failed" ? "failed" : "skipped";
  await db.membershipCertificate.update({ where: { id: c.id }, data: {
    deliveryStatus: status, sendCount: r.status === "duplicate" ? c.sendCount : Math.max(c.sendCount, attempt), deliveredAt: status === "sent" ? new Date() : c.deliveredAt,
    deliveryDetail: r.status === "sent" ? "" : r.status === "duplicate" ? c.deliveryDetail : r.status === "failed" ? "Email provider error — resend from Admin" : `Not sent (${r.status})`,
  } });
  await audit(actorId, opts.resend ? "certificate:resend" : "certificate:email", c.memberId, `${c.certNo} · ${r.status}`);
  return { status: r.status };
}

export async function resendCertificate(certId: string, actorId: string) {
  return deliverCertificate(certId, actorId, { resend: true });
}

/* ---------------- Status and public verification ---------------- */

export type CertState = "active" | "expired" | "revoked" | "reissued" | "inactive";
export const CERT_STATE: Record<CertState, { label: string; tone: "success" | "warning" | "error" | "neutral" }> = {
  active: { label: "Active", tone: "success" }, expired: { label: "Expired", tone: "warning" }, revoked: { label: "Revoked", tone: "error" },
  reissued: { label: "Reissued (replaced)", tone: "neutral" }, inactive: { label: "Membership not active", tone: "warning" },
};
export const DELIVERY: Record<string, { label: string; tone: "success" | "warning" | "error" | "neutral" }> = {
  pending: { label: "Email pending", tone: "neutral" }, sent: { label: "Emailed", tone: "success" }, failed: { label: "Delivery failed", tone: "error" }, skipped: { label: "Not emailed", tone: "warning" },
};

/** Live state of a certificate from the record and the member's current membership. */
export function certState(c: Pick<MembershipCertificate, "status">, m: { status: string; validUntil: Date | null } | null): CertState {
  if (c.status === "REVOKED") return "revoked";
  if (c.status === "SUPERSEDED") return "reissued";
  if (!m) return "inactive";
  if (m.status === "EXPIRED" || (m.validUntil && m.validUntil < today())) return "expired";
  if (m.status !== "ACTIVE") return "inactive";
  return "active";
}

const MEMBERSHIP_LABEL: Record<string, string> = { ACTIVE: "Active", EXPIRED: "Expired", HOLD: "Suspended", CANCELLED: "Cancelled" };

/** Public verification view. Contains only what is printed on the certificate plus live status — never contact
 *  details, date of birth, community or disability information, payment details or internal ids. */
export async function verifyView(tok: string) {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(tok)) return null;
  const c = await db.membershipCertificate.findUnique({ where: { token: tok } });
  if (!c) return null;
  const m = await db.member.findUnique({ where: { id: c.memberId }, select: { status: true, validUntil: true, category: { select: { name: true } } } });
  const state = certState(c, m);
  return {
    state, name: c.name, certNo: c.certNo, category: c.category, memberNo: c.memberNo, issuedOn: c.issuedOn, term: c.term, validUntil: state === "active" ? (m?.validUntil ?? null) : c.validUntil,
    membership: m ? (MEMBERSHIP_LABEL[m.status] ?? "Not active") : "Not found", revokedOn: c.revokedAt, checkedAt: new Date(),
  };
}
