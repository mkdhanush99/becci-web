// Cashfree returns here with ?order_id=. The page never trusts the query string: settleOrder asks Cashfree for the
// order and changes the membership only when it is PAID. Annual members are offered the lifetime upgrade here.
import type { Metadata } from "next";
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
