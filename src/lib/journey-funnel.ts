import "server-only";
// Member journey funnel (Admin → Analytics). Counts of distinct members at each stage, read from saved records only:
// no form contents, no contact details, no community data. A started payment is counted separately from a confirmed
// one — a payment attempt is never a payment.
import { db } from "./db";
import { isKycVerified } from "./kyc";

export type FunnelStep = { key: string; label: string; value: number };

export async function journeyFunnel(): Promise<FunnelStep[]> {
  const members = { role: "member" };
  const [started, registered, kycRows, verifyStarted, submitted, approved, payStarted, payOrders, payRows, activated, certs] = await Promise.all([
    db.member.count({ where: members }),
    db.member.count({ where: { ...members, tempNo: { not: null } } }),
    db.member.findMany({ where: { ...members, data: { contains: "\"kyc\"" } }, select: { data: true } }),
    Promise.all([
      db.verificationRequest.findMany({ distinct: ["memberId"], select: { memberId: true } }),
      db.communityVerification.findMany({ distinct: ["memberId"], select: { memberId: true } }),
    ]),
    db.member.count({ where: { ...members, submittedAt: { not: null } } }),
    db.member.count({ where: { ...members, status: { in: ["APPROVED", "ACTIVE", "EXPIRED"] } } }),
    db.membershipOrder.findMany({ where: { purpose: "joining" }, distinct: ["memberId"], select: { memberId: true } }),
    db.membershipOrder.findMany({ where: { purpose: "joining", status: "PAID" }, distinct: ["memberId"], select: { memberId: true } }),
    db.payment.findMany({ where: { purpose: "joining", voidedAt: null }, distinct: ["memberId"], select: { memberId: true } }),
    db.member.count({ where: { ...members, memberNo: { not: null }, status: { in: ["ACTIVE", "EXPIRED"] } } }),
    db.membershipCertificate.findMany({ where: { status: { in: ["ISSUED", "SUPERSEDED"] } }, distinct: ["memberId"], select: { memberId: true } }),
  ]);
  const kyc = kycRows.filter((r) => isKycVerified(r.data)).length;
  const vs = new Set([...verifyStarted[0], ...verifyStarted[1]].map((r) => r.memberId)).size;
  const paid = new Set([...payOrders, ...payRows].map((r) => r.memberId)).size;
  return [
    { key: "registration_started", label: "Registration started", value: started },
    { key: "registration_completed", label: "Registration completed (mobile verified)", value: registered },
    { key: "verification_started", label: "Verification started (KYC, KYB or community)", value: Math.max(vs, kyc) },
    { key: "verification_completed", label: "Identity verified (KYC)", value: kyc },
    { key: "application_submitted", label: "Membership application submitted", value: submitted },
    { key: "approved", label: "Approved by BECCI", value: approved },
    { key: "payment_initiated", label: "Payment started", value: payStarted.length },
    { key: "payment_confirmed", label: "Payment confirmed (or fee waived)", value: paid },
    { key: "activated", label: "Membership activated", value: activated },
    { key: "certificate_issued", label: "Certificate issued", value: certs.length },
  ];
}
