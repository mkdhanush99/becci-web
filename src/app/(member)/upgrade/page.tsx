// Membership plans and online payment (Cashfree). What the member can do depends on where they are:
// registered → apply first; in review → see the plans; approved → pay to activate; annual member → renew when due
// or upgrade to lifetime; lifetime member → nothing to pay.
import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { membershipState as journeyState } from "@/lib/journey";
import { extraOffers, memberPlans, offerFor, type Offer } from "@/lib/membership-pay";
import { bizCategory, bizFor, BIZ_STATUS } from "@/lib/bizconnect";
import { inr } from "@/lib/plans";
import { PayButton } from "./PayButton";
import { cashfreeReady } from "@/lib/cashfree";
import { isLifetime, planShort } from "@/lib/plans";
import { ButtonLink, Card, Icon, MemberPage, StatusPill } from "@/design/ui";
import { PlanCards, VALUE } from "./PlanCards";
import { termEnd, today } from "@/lib/membership";

export const metadata: Metadata = { title: "Membership plans" };
export const dynamic = "force-dynamic";

export default async function MembershipPlans({ searchParams }: { searchParams: Promise<{ paid?: string }> }) {
  const { paid } = await searchParams;
  const m = await requireMember();
  const plans = await memberPlans();
  const state = journeyState(m.status);
  const current = m.categoryId ? await db.category.findUnique({ where: { id: m.categoryId }, select: { id: true, name: true, term: true } }) : null;
  const lifetimeNow = m.status === "ACTIVE" && !m.validUntil && isLifetime(current);
  const buying = m.status === "APPROVED" || ((m.status === "ACTIVE" || m.status === "EXPIRED") && !lifetimeNow);
  const [extras, biz, bizCat] = await Promise.all([extraOffers(m), bizFor(m.id), bizCategory()]);
  const d2 = (d: Date) => d.toLocaleDateString("en-IN", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
  // What an annual payment made today gives: a renewal continues the day after the current end date.
  const t0 = today();
  const annualUntil = m.status === "ACTIVE" && m.validUntil && m.validUntil >= t0 ? termEnd(new Date(m.validUntil.getTime() + 864e5)) : termEnd(t0);
  const offers: Record<number, Offer | null> | undefined = buying ? Object.fromEntries(await Promise.all(plans.map(async (p) => [p.id, await offerFor(m, p)] as const))) : undefined;

  const head = lifetimeNow ? { title: "You are a lifetime member", lead: `Your ${current!.name} never needs renewal. Thank you for backing BECCI.` }
    : m.status === "APPROVED" ? { title: "Activate your membership", lead: "BECCI has approved your application. Choose a plan and pay online — your membership number is issued as soon as the payment is confirmed." }
    : m.status === "ACTIVE" ? { title: "Your membership plan", lead: "Go lifetime once and never think about renewals again." }
    : m.status === "EXPIRED" ? { title: "Renew your membership", lead: "Your membership has ended. Renew for a year, or go lifetime and never renew again." }
    : state === "pending" || state === "action" ? { title: "Membership plans", lead: "BECCI is reviewing your application. As soon as it is approved, you can pay here and become an active member." }
    : state === "not_applied" ? { title: "Become a BECCI member", lead: "Apply in one step. BECCI reviews your application; once approved, choose your plan and pay online." }
    : { title: "Membership plans", lead: "Contact BECCI support about your membership." };

  const browse = state === "not_applied"
    ? (p: { id: number; term: string }) => <ButtonLink href="/apply" icon="arrow-right" variant={isLifetime(p) ? "primary" : "secondary"} className="w-full">Apply now · pay after approval</ButtonLink>
    : () => <p className="t-body-s flex min-h-11 items-center gap-2 text-text-secondary"><Icon name="clock" size={16} />{state === "action" ? "Update your application to continue" : "Payment opens after approval"}</p>;

  return (
    <MemberPage crumb="Dashboard" back="/dashboard" title={head.title} lead={head.lead} wide>
      <div className="flex flex-col gap-8" data-membership-plans={m.status}>
        {paid === "form" && m.status !== "ACTIVE" && (
          <p role="status" data-form-paid className="t-body-s rounded-ds-md border border-status-success bg-status-success-bg px-4 py-3 text-text-primary">Thank you. BECCI will confirm your payment with Cashfree and activate your membership. You will get an SMS and email once it is active.</p>
        )}
        {buying && !cashfreeReady() && plans.length > 0 && !plans.some((p) => p.payUrl) && (
          <p role="status" className="t-body-s rounded-ds-md border border-status-warning bg-status-warning-bg px-4 py-3 text-text-primary">Online payment is being switched on. You can choose your plan now; if payment does not open, try again later or contact BECCI support.</p>
        )}
        {state === "action" && <ButtonLink href="/app" icon="arrow-right" className="w-fit">Update your application</ButtonLink>}
        {plans.length === 0 ? (
          <Card className="p-6"><p className="t-body-m text-text-secondary">Membership plans are being set up. Please check back soon.</p></Card>
        ) : !lifetimeNow ? (
          <>
            {/* Value first, price second: what membership gives, one line each, before any number. */}
            <section aria-labelledby="get-h" className="flex flex-col gap-3" data-value-first>
              <h2 id="get-h" className="t-h3 text-text-primary">What you get as a member</h2>
              <ul className="grid gap-2 sm:grid-cols-2">
                {VALUE.map((v) => (
                  <li key={v.t} className="t-body-m flex items-center gap-3 rounded-ds-md border border-border-default bg-bg-surface px-3 py-3 text-text-primary">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-ds-md bg-bg-accent-soft text-action-primary" aria-hidden><Icon name={v.icon} size={20} /></span>{v.t}
                  </li>
                ))}
              </ul>
            </section>
            <PlanCards plans={plans} offers={offers} currentId={m.status === "ACTIVE" ? current?.id ?? null : null} browse={browse} annualUntil={buying ? annualUntil : null} />
          </>
        ) : (
          <Card className="flex items-center gap-3 p-5"><StatusPill tone="success">Lifetime</StatusPill><span className="t-body-m text-text-primary">{planShort(current!.name)} · no renewal dates</span></Card>
        )}
        {extras.upkeepUntil && (
          <Card as="section" aria-labelledby="upk-h" className="flex flex-col gap-3 p-5" data-upkeep>
            <h2 id="upk-h" className="t-h4 text-text-primary">Annual maintenance fee</h2>
            <p className="t-body-s text-text-secondary">
              {extras.upkeepWaived ? "Covered by your active Biz Connect membership." : `${inr(extras.upkeepFee)} a year keeps your Associate benefits running, including your complimentary Marketplace listing. Your lifetime membership never lapses.`}
            </p>
            <p className="t-label-m text-text-primary" data-upkeep-until>Paid until {d2(extras.upkeepUntil)}</p>
            {extras.upkeep && <PayButton extra="upkeep" className="w-fit">Pay {inr(extras.upkeep.amount)}</PayButton>}
          </Card>
        )}
        <Card as="section" aria-labelledby="bc-h" className="flex flex-col gap-3 p-5" data-biz-plan>
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="bc-h" className="t-h4 text-text-primary">Biz Connect</h2>
            {biz && <StatusPill tone={biz.status === "active" ? "success" : biz.status === "rejected" || biz.status === "expired" ? "warning" : "neutral"}>{BIZ_STATUS[biz.status]}</StatusPill>}
          </div>
          <p className="t-body-s text-text-secondary">{bizCat ? `${inr(bizCat.fee)} a year plus` : "An annual fee plus"} weekly chapter event charges. Chapter-based business networking for BC/OBC business owners: referrals, gives and asks, 1:1 meetings and business presentations, with every Associate benefit. Admission is by application and chapter vacancy.</p>
          {extras.biz ? <PayButton extra="bizconnect" className="w-fit">Pay {inr(extras.biz.amount)}</PayButton>
            : <ButtonLink href="/biz-connect/apply" variant="secondary" icon="arrow-right" className="w-fit">{biz && biz.status !== "withdrawn" ? "View your Biz Connect status" : "Apply for Biz Connect"}</ButtonLink>}
        </Card>
        <section aria-labelledby="faq-h" className="grid gap-6">
          <Card className="flex flex-col gap-3 p-5">
            <h2 id="faq-h" className="t-h4 text-text-primary">Good to know</h2>
            <dl className="flex flex-col gap-3">
              {[["When do I pay?", "After BECCI approves your application. Nothing is charged before that."], ["Will I be charged again automatically?", "No. Every payment is one-time. Annual members get reminders 30 and 7 days before the end date and choose whether to renew."], ["Is it safe?", "Payment runs on Cashfree's secure page. BECCI never sees your card or UPI PIN."], ["If a payment fails", "Nothing changes and you can try again. If money left your account, contact BECCI support with the time of payment."]].map(([q, a]) => (
                <div key={q}><dt className="t-label-m text-text-primary">{q}</dt><dd className="t-body-s text-text-secondary">{a}</dd></div>
              ))}
            </dl>
          </Card>
        </section>
      </div>
    </MemberPage>
  );
}
