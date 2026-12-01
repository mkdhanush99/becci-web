import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { memberView } from "@/lib/member-view";
import { fmtMemberId, parsePaymentRecord, parseRenewalReq, parseValidUntil } from "@/lib/membership";
import { MembershipClient } from "./MembershipClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "My Membership" };

export default async function MyMembershipPage() {
  const me = await requireMember();
  const [m, categories, paymentPosts, renewalPosts, docs] = await Promise.all([
    db.member.findUnique({ where: { id: me.id }, include: { category: true, community: true } }),
    db.category.findMany({ orderBy: { fee: "asc" } }),
    db.post.findMany({ where: { kind: "PAYMENT_RECORD", link: me.id }, orderBy: { createdAt: "desc" } }),
    db.post.findMany({ where: { kind: "RENEWAL_REQ", link: me.id }, orderBy: { createdAt: "desc" } }),
    db.document.findMany({ where: { memberId: me.id }, select: { id: true, kind: true, label: true, status: true } }),
  ]);

  if (!m) return null;
  const view = memberView(m, null);
  const validUntil = parseValidUntil(m.data);
  const payments = paymentPosts.map((p) => parsePaymentRecord(p.body)).filter((x): x is NonNullable<typeof x> => Boolean(x));
  const renewals = renewalPosts.map((p) => parseRenewalReq(p.body)).filter((x): x is NonNullable<typeof x> => Boolean(x));

  return (
    <MembershipClient
      member={{
        name: m.name,
        status: m.status,
        statusLabel: view.membership.label,
        statusTone: view.membership.tone,
        statusNote: m.statusNote,
        registrationId: view.registrationId,
        appRef: m.appRef ?? "",
        memberIdLabel: fmtMemberId(m.memberNo),
        hasMemberNo: Boolean(m.memberNo),
        categoryId: m.categoryId,
        categoryName: m.category?.name ?? "",
        categoryFee: m.category?.fee ?? 0,
        validUntil,
        communityName: m.community ? `${m.community.name} (${m.community.state})` : "",
      }}
      categories={categories.map((c) => ({
        id: c.id,
        name: c.name,
        fee: c.fee,
        features: c.features.split(",").map((s) => s.trim()).filter(Boolean),
      }))}
      payments={payments}
      renewals={renewals}
      docs={docs}
    />
  );
}
