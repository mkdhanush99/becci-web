import "server-only";
// Data for the mobile app shell and the membership pass. Reuses the website's server logic; presents nothing itself.
import { db } from "@/lib/db";
import { avatarUrl } from "@/lib/avatar";
import { kycStatus } from "@/lib/kyc";
import { formatMemberNo } from "@/lib/membership";
import { membershipLabel } from "@/lib/member-view";
import { isLifetime } from "@/lib/plans";
import type { PassData } from "./Pass";

type M = Awaited<ReturnType<typeof import("@/lib/auth").requireMember>>;
const day = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

export async function shell(m: M) {
  const unread = await db.notification.count({ where: { memberId: m.id, readAt: null } }).catch(() => 0);
  return { initials: m.name, avatar: avatarUrl(m.id, m.data), unread };
}

export async function passFor(m: M): Promise<PassData> {
  const [category, passport, cert] = await Promise.all([
    m.categoryId ? db.category.findUnique({ where: { id: m.categoryId }, select: { name: true, term: true } }).catch(() => null) : null,
    db.passport.findUnique({ where: { memberId: m.id }, select: { status: true } }).catch(() => null),
    db.membershipCertificate.findFirst({ where: { memberId: m.id, status: "ISSUED" }, select: { id: true } }).catch(() => null),
  ]);
  const active = m.status === "ACTIVE";
  const lifetime = active && !m.validUntil && isLifetime(category);
  return {
    name: m.name, avatar: avatarUrl(m.id, m.data), number: formatMemberNo(m.memberNo) || null,
    plan: active ? category?.name ?? "BECCI membership" : "Membership application",
    validity: !active ? "After activation" : lifetime ? "Lifetime" : m.validUntil ? `Until ${day(m.validUntil)}` : "Active",
    status: active ? "Active" : membershipLabel(m.status).label, active,
    verified: kycStatus(m.data).kyc, since: active && m.memberSince ? day(m.memberSince) : null,
    passportLive: passport?.status === "live", certificate: !!cert,
  };
}

export const inr = (rupees: number) => `₹${Math.round(rupees).toLocaleString("en-IN")}`;
export const inrPaise = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
