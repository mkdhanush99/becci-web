// Cashfree returns here with ?order_id=. The page never trusts the query string: settleOrder asks Cashfree for the
// order and changes the membership only when it is PAID. Annual members are offered the lifetime upgrade here.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { memberPlans, offerFor, settleOrder } from "@/lib/membership-pay";
import { formatMemberNo } from "@/lib/membership";
import { inr, isLifetime, lifetimePlan, planShort, breakEvenYears } from "@/lib/plans";
import { ButtonLink, Card, Icon } from "@/design/ui";
import { PayButton } from "../PayButton";

export const metadata: Metadata = { title: "Payment" };
export const dynamic = "force-dynamic";

export default async function PaymentReturn({ searchParams }: { searchParams: Promise<{ order_id?: string }> }) {
  const m = await requireMember();
  const orderId = String((await searchParams).order_id ?? "");
  const mine = orderId ? await db.membershipOrder.findUnique({ where: { orderId } }) : null;
  if (!mine || mine.memberId !== m.id) notFound();
  const o = (await settleOrder(orderId))!;
  const cat = await db.category.findUnique({ where: { id: o.categoryId }, select: { name: true, term: true } });
  const me = await db.member.findUnique({ where: { id: m.id }, select: { id: true, status: true, memberNo: true, categoryId: true, validUntil: true } });

  // Paid, but the membership is not in place yet: never show it as active.
  if (o.status === "PAID" && /^(applying|apply_failed):/.test(o.failReason)) {
    return (
      <main className="mx-auto flex w-full max-w-[600px] flex-col items-center gap-4 px-4 pb-16 pt-10 text-center" data-payment-result="processing">
        <h1 className="page-title">{o.amount > 0 ? "Payment received" : "Almost done"}</h1>
        <p className="t-body-m text-text-secondary">{o.amount > 0 ? `We have your payment of ${inr(o.amount)}. ` : ""}Your membership is still being updated. Do not pay again. Refresh this page in a few minutes, or contact BECCI support with the reference below.</p>
        <p className="t-body-s break-all text-text-primary">{o.orderId}</p>
      </main>
    );
  }

  if (o.status === "PAID") {
    const plans = await memberPlans();
    const life = lifetimePlan(plans);
    const upsell = me && life && !isLifetime(cat) ? await offerFor(me, life) : null;
    const years = breakEvenYears(plans);
    const title = o.purpose === "upkeep" ? "Maintenance fee received" : o.purpose === "bizconnect" ? "Biz Connect is active" : o.purpose === "upgrade" ? "You are now a lifetime member" : o.purpose === "renewal" ? "Membership renewed" : "Welcome to BECCI";
    const extraLine = o.purpose === "upkeep" ? "Your Associate benefits, including your Marketplace listing, continue for another year." : o.purpose === "bizconnect" ? "Your Biz Connect membership and chapter access are active for 12 months." : null;
    return (
      <main className="mx-auto flex w-full max-w-[600px] flex-col gap-6 px-4 pb-16 pt-10" data-payment-result="paid">
        <header className="flex flex-col items-center gap-3 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-status-success-bg text-status-success"><Icon name="check" size={28} /></span>
          <h1 className="page-title">{title}</h1>
          <p className="t-body-m text-text-secondary">{o.amount > 0 ? `Payment of ${inr(o.amount)} received.` : "Your fee was waived."} {extraLine ?? <>Your {cat?.name ?? "membership"} is active{isLifetime(cat) ? " for life" : ""}.</>} A receipt is on its way by email.</p>
        </header>
        <Card className="p-5">
          <dl className="grid gap-3 sm:grid-cols-2">
            <div><dt className="t-caption text-text-tertiary">Membership no.</dt><dd className="t-label-m text-text-primary" data-member-no>{formatMemberNo(me?.memberNo) ?? "Being issued"}</dd></div>
            <div><dt className="t-caption text-text-tertiary">Plan</dt><dd className="t-label-m text-text-primary">{cat ? planShort(cat.name) : "—"} · {isLifetime(cat) ? "Lifetime" : me?.validUntil ? `valid until ${me.validUntil.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}` : "Annual"}</dd></div>
            <div className="sm:col-span-2"><dt className="t-caption text-text-tertiary">Payment reference</dt><dd className="t-body-s break-all text-text-primary">{o.orderId}</dd></div>
          </dl>
        </Card>
        {/* Point forward: the first three things a new or renewed member does, each an existing page. */}
        {!["upkeep"].includes(o.purpose) && (
          <section aria-labelledby="next-h" className="flex flex-col gap-2" data-next-steps>
            <h2 id="next-h" className="t-h4 text-text-primary">What to do next</h2>
            <ul className="flex flex-col gap-2">
              {([["id-card", "Show your Digital ID", "Your membership card, ready on your phone", "/profile/card"], ["globe", "Set up your Passport", "One link, QR and PDF for your business", "/passport"], ["users", "Meet members", "Find members and connect", "/community"]] as const).map(([ic, t, sub, href]) => (
                <li key={href}><Link href={href} className="reg-row flex min-h-16 items-center gap-3 rounded-ds-md border border-border-default px-4 py-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-ds-md bg-bg-accent-soft text-action-primary" aria-hidden><Icon name={ic} size={20} /></span>
                  <span className="flex min-w-0 flex-1 flex-col"><span className="t-body-m-strong text-text-primary">{t}</span><span className="t-body-s text-text-secondary">{sub}</span></span>
                  <Icon name="chevron-right" size={18} className="shrink-0 text-text-tertiary" />
                </Link></li>
              ))}
            </ul>
          </section>
        )}
        {upsell && life && (
          <Card className="flex flex-col gap-3 border-action-primary p-5" data-upsell="lifetime">
            <p className="t-overline text-text-accent">Never renew again</p>
            <h2 className="t-h4 text-text-primary">Go lifetime with {planShort(life.name)}</h2>
            <p className="t-body-s text-text-secondary">One payment of {inr(upsell.amount)}{years ? ` — about the cost of ${years} years of renewals` : ""}. Your membership never lapses and you get no renewal reminders.</p>
            <PayButton categoryId={life.id} className="w-full sm:w-auto">{`Upgrade for ${inr(upsell.amount)}`}</PayButton>
          </Card>
        )}
        <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
          <ButtonLink href="/dashboard" icon="arrow-right">Go to dashboard</ButtonLink>
          <ButtonLink href="/profile" variant="ghost">Download receipt</ButtonLink>
        </div>
      </main>
    );
  }

  const waiting = o.status === "CREATED";
  return (
    <main className="mx-auto flex w-full max-w-[560px] flex-col gap-6 px-4 pb-16 pt-10 text-center" data-payment-result={waiting ? "pending" : "failed"}>
      <span className={`mx-auto flex size-14 items-center justify-center rounded-full ${waiting ? "bg-status-warning-bg text-status-warning" : "bg-status-error-bg text-status-error"}`}><Icon name={waiting ? "clock" : "alert-circle"} size={28} /></span>
      <h1 className="page-title">{waiting ? "Confirming your payment" : "Payment not completed"}</h1>
      <p className="t-body-m text-text-secondary">
        {waiting ? "We have not received confirmation from the bank yet. This can take a minute. Refresh this page; if you paid, your membership activates automatically — you will not be charged twice."
          : "Nothing changed on your membership. If money left your account, contact BECCI support with this reference."}
      </p>
      <p className="t-caption break-all text-text-tertiary">Reference {o.orderId}</p>
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
        {waiting ? <ButtonLink href={`/upgrade/return?order_id=${encodeURIComponent(o.orderId)}`} icon="refresh">Check again</ButtonLink> : <ButtonLink href="/upgrade" icon="arrow-right">Try again</ButtonLink>}
        <ButtonLink href="/support" variant="ghost">Contact support</ButtonLink>
      </div>
    </main>
  );
}
