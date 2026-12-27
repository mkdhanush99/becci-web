// BECCI membership card (reached from My Profile & Membership). Server-side: the signed-in member's own record
// only. An active membership shows its membership number; any other status is shown as it is, never as a
// membership. No contact details, DOB, community or documents reach the card.
import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { registrationId } from "@/lib/bdp";
import { STATUS } from "@/lib/org";
import { membershipLabel } from "@/lib/member-view";
import { passportQrSvg, passportUrl } from "@/lib/passport";
import { day } from "@/lib/format";
import { avatarUrl } from "@/lib/avatar";
import { Icon } from "@/design/ui";
import { MembershipCard, type CardData } from "./MembershipCard";
import { formatMemberNo } from "@/lib/member-no";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Membership card · BECCI Digital Passport" };

export default async function MembershipCardPage() {
  const me = await requireMember();
  const [m, passport] = await Promise.all([
    db.member.findUnique({ where: { id: me.id }, select: { name: true, status: true, memberNo: true, tempNo: true, submittedAt: true, createdAt: true, data: true, validUntil: true, category: { select: { name: true } } } }),
    db.passport.findUnique({ where: { memberId: me.id }, select: { slug: true, status: true } }),
  ]);
  if (!m) return null;
  const reg = (() => { try { return JSON.parse(m.data || "{}").reg ?? {}; } catch { return {}; } })();
  const active = m.status === "ACTIVE";
  const status = membershipLabel(m.status);
  const at = m.submittedAt ?? m.createdAt;
  // Only a live Passport of an active member goes on the card; the QR encodes only its public link.
  const pUrl = active && passport?.status === "live" ? passportUrl(passport.slug) : null;
  const d: CardData = {
    active,
    name: m.name,
    photo: avatarUrl(me.id, m.data),
    memberNo: active ? formatMemberNo(m.memberNo) : null,
    registrationId: registrationId(m.tempNo, reg.state ?? "", at) || "Not issued yet",
    category: active ? m.category?.name ?? null : null,
    statusLabel: active ? "Active" : status.label,
    statusMsg: active && !m.memberNo
      ? "Your membership is active. BECCI has not issued your membership number yet; your registration ID is shown until it does."
      : STATUS[m.status]?.msg ?? "Your registration is not complete yet.",
    registeredSince: at.toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "Asia/Kolkata" }),
    asOf: day(new Date()),
    validUntil: active && m.validUntil ? m.validUntil.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : null,
    passport: pUrl ? { url: pUrl, qrSvg: await passportQrSvg(pUrl) } : null,
  };
  return (
    <main className="flex w-full min-w-0 flex-col gap-4 px-4 pb-10 pt-4 sm:px-6 lg:px-8 lg:pt-6">
      <Link href="/profile" className="t-label-s flex min-h-11 w-fit items-center gap-1 text-text-tertiary hover:text-text-accent lg:hidden"><Icon name="chevron-left" size={16} />My Profile &amp; Membership</Link>
      <MembershipCard d={d} />
    </main>
  );
}
