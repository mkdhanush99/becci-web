// Apply for Biz Connect Membership (membership policy §6.3): an expression of interest. Admission is decided by
// BECCI in the backend after verification, chapter allocation and vacancy checks; payment opens only after approval.
import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { BIZ_STATUS, bizCategory, bizFor, canApply, myBusinesses } from "@/lib/bizconnect";
import { extraOffers } from "@/lib/membership-pay";
import { inr } from "@/lib/plans";
import { Alert, ButtonLink, Card, Icon, MemberPage, StatusPill } from "@/design/ui";
import { PayButton } from "../../upgrade/PayButton";
import { ApplyForm } from "./ApplyForm";
import { withdrawAction } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Biz Connect membership" };

const STEPS = ["You apply here", "A Membership Officer calls you and verifies your business", "BECCI finds your chapter and checks the vacancy in your business category", "Your application is approved", "You pay the annual fee through the official BECCI payment link", "Biz Connect and your chapter open straight away"];
const d2 = (d: Date) => d.toLocaleDateString("en-IN", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });

export default async function BizApply({ searchParams }: { searchParams: Promise<{ sent?: string }> }) {
  await searchParams;
  const m = await requireMember();
  const [biz, businesses, cat, extras] = await Promise.all([bizFor(m.id), myBusinesses(m.id), bizCategory(), extraOffers(m)]);
  const open = biz && ["applied", "contacted", "approved", "active", "expired"].includes(biz.status);

  return (
    <MemberPage crumb="Biz Connect" back="/biz-connect" title="Biz Connect membership"
      lead={`BECCI's structured business networking for BC/OBC business owners, through local chapters.${cat ? ` ${inr(cat.fee)} a year, plus weekly chapter event charges.` : ""}`}>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-6">
          {open && biz ? (
            <Card as="section" className="flex flex-col gap-4 p-5" data-biz-status={biz.status}>
              <div className="flex flex-wrap items-center gap-2"><h2 className="t-h4 text-text-primary">Your Biz Connect</h2><StatusPill tone={biz.status === "active" ? "success" : biz.status === "expired" ? "warning" : "neutral"}>{BIZ_STATUS[biz.status]}</StatusPill></div>
              <dl className="grid gap-3 sm:grid-cols-2">
                <div><dt className="t-caption text-text-tertiary">Business</dt><dd className="t-body-m text-text-primary">{biz.businessName}</dd></div>
                <div><dt className="t-caption text-text-tertiary">Category</dt><dd className="t-body-m text-text-primary">{biz.businessCategory}</dd></div>
                {biz.chapter && <div><dt className="t-caption text-text-tertiary">Chapter</dt><dd className="t-body-m text-text-primary">{biz.chapter.name}</dd></div>}
                {biz.validUntil && <div><dt className="t-caption text-text-tertiary">{biz.status === "expired" ? "Ended" : "Valid until"}</dt><dd className="t-body-m text-text-primary">{d2(biz.validUntil)}</dd></div>}
              </dl>
              {biz.status === "applied" || biz.status === "contacted" ? (
                <>
                  <p className="t-body-s text-text-secondary">{biz.status === "applied" ? "Your application is with BECCI. A Membership Officer will call you to verify your business." : "A Membership Officer is reviewing your application and the vacancy in your chapter."} Applying does not guarantee admission.</p>
                  <form action={withdrawAction}><button type="submit" className="t-label-m text-text-accent underline">Withdraw my application</button></form>
                </>
              ) : extras.biz ? (
                <>
                  <p className="t-body-s text-text-secondary">{biz.status === "approved" ? "Your application is approved. Pay the annual fee to activate Biz Connect." : biz.status === "expired" ? "Renew to return to your chapter. Your chapter seat is kept where possible." : "Renew now so your chapter access continues without a break."}</p>
                  <PayButton extra="bizconnect" className="w-fit">Pay {inr(extras.biz.amount)}</PayButton>
                </>
              ) : biz.status === "active" ? (
                <p className="t-body-s text-text-secondary">You have every Associate-level benefit and full chapter networking while Biz Connect is active.</p>
              ) : null}
            </Card>
          ) : (
            <Card as="section" className="flex flex-col gap-4 p-5">
              <h2 className="t-h4 text-text-primary">Apply for Biz Connect Membership</h2>
              {biz?.status === "rejected" && <Alert tone="warning" title="Your last application was not approved">{biz.decisionNote}</Alert>}
              {!canApply(m) ? <Alert tone="info" title="Not open to your account">Contact BECCI support about Biz Connect.</Alert>
                : businesses.length === 0 ? (
                  <div className="flex flex-col gap-3">
                    <p className="t-body-m text-text-secondary">Biz Connect is for members who own or run an active business. Add your business first.</p>
                    <ButtonLink href="/businesses/new" icon="plus" className="w-fit">Add your business</ButtonLink>
                  </div>
                ) : <ApplyForm businesses={businesses} district={m.district} />}
            </Card>
          )}
        </div>
        <aside className="flex flex-col gap-4">
          <h2 className="t-h4 text-text-primary">How admission works</h2>
          <ol className="flex flex-col gap-3">
            {STEPS.map((s, i) => <li key={s} className="t-body-s flex gap-3 text-text-secondary"><span className="t-label-s flex size-6 shrink-0 items-center justify-center rounded-full bg-bg-accent-soft text-text-accent">{i + 1}</span>{s}</li>)}
          </ol>
          <p className="t-caption flex gap-2 text-text-tertiary"><Icon name="shield" size={14} className="mt-0.5 shrink-0" />Pay only through the official BECCI payment link. BECCI staff never collect the annual fee in a personal account.</p>
        </aside>
      </div>
    </MemberPage>
  );
}
