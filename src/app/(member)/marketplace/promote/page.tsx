// Complimentary Marketplace listing (Associate and Biz Connect members).
import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { adEntitlement } from "@/lib/market-ad";
import { ButtonLink, MemberPage, StatusPill } from "@/design/ui";
import { AdForm } from "./AdForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your Marketplace listing" };

export default async function Promote() {
  const m = await requireMember();
  const [e, ad, businesses] = await Promise.all([adEntitlement(m), db.marketAd.findUnique({ where: { memberId: m.id } }), db.business.findMany({ where: { memberId: m.id, archivedAt: null }, select: { id: true, name: true } })]);
  return (
    <MemberPage crumb="Marketplace" back="/marketplace" title="Your complimentary Marketplace listing" lead="Promote your business, product or service at the top of the BECCI Marketplace. BECCI approves the content before it goes live.">
      <div className="flex max-w-[640px] flex-col gap-5" data-promote={e.ok ? "ok" : "locked"}>
        <p className="t-body-s text-text-secondary">{e.why}</p>
        {ad && <p className="t-body-s flex items-center gap-2">Current listing: <StatusPill tone={ad.status === "approved" ? "success" : ad.status === "rejected" ? "warning" : "neutral"}>{ad.status === "approved" ? (e.ok ? "Live" : "Paused") : ad.status === "rejected" ? "Needs changes" : "Waiting for approval"}</StatusPill>{ad.modNote && <span className="text-text-secondary">{ad.modNote}</span>}</p>}
        {e.ok ? <AdForm businesses={businesses} initial={ad && { businessId: ad.businessId, title: ad.title, description: ad.description }} />
          : <ButtonLink href="/upgrade" icon="arrow-right" className="w-fit">See membership options</ButtonLink>}
      </div>
    </MemberPage>
  );
}
