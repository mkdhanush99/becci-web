// Membership plans side by side. The lifetime plan leads (it is the better value, stated as arithmetic from the
// two real fees, never as an invented saving); the annual plan shows its monthly equivalent. Fees, terms and
// waivers come from the Category table and the fee-waiver policy.
import type { ReactNode } from "react";
import { Icon, cx } from "@/design/ui";
import { breakEvenYears, inr, isLifetime, perMonth, planShort, type Plan } from "@/lib/plans";
import type { Offer } from "@/lib/membership-pay";
import { PayButton } from "./PayButton";

export const BENEFITS = ["Listing in the BECCI member directory", "Referrals, requirements and partnership exchange", "GST invoicing with UPI payment links", "Chapter meetings, events and 1:1 meetings", "Opportunities and government scheme matching"];

type Props = {
  plans: Plan[];
  /** Per plan id: what the member can pay now. Omit (browse mode) to show prices without a pay button. */
  offers?: Record<number, Offer | null>;
  currentId?: number | null;
  /** Browse mode: the action under each plan (for example, apply first). */
  browse?: (p: Plan) => ReactNode;
  compact?: boolean;
};

export function PlanCards({ plans, offers, currentId, browse, compact }: Props) {
  const years = breakEvenYears(plans);
  const ordered = [...plans].sort((a, b) => Number(isLifetime(b)) - Number(isLifetime(a)) || b.fee - a.fee);
  const annual = plans.find((p) => !isLifetime(p));
  return (
    <div className="flex flex-col gap-3">
      <ul className={cx("grid gap-4", ordered.length > 1 && "md:grid-cols-2")} data-plans>
        {ordered.map((p) => {
          const life = isLifetime(p);
          const offer = offers?.[p.id] ?? null;
          const current = currentId === p.id;
          const price = offer ? offer.amount : p.fee;
          return (
            <li key={p.id} data-plan={p.id} data-plan-term={p.term}
              className={cx("relative flex flex-col gap-4 rounded-ds-lg border bg-bg-surface p-5 sm:p-6", life ? "border-action-primary shadow-[0_0_0_1px_var(--color-action-primary)]" : "border-border-default")}>
              {life && <span className="t-label-s absolute -top-3 left-5 rounded-full bg-action-primary px-3 py-1 text-text-on-inverse">Best value</span>}
              <div className="flex flex-col gap-0.5">
                <h3 className="t-h4 text-text-primary">{planShort(p.name)}</h3>
                <p className="t-caption text-text-secondary">{life ? "Lifetime membership" : "Annual membership"}</p>
              </div>
              <div className="flex flex-col gap-1" data-waiver-quote={offer && offer.waived > 0 ? p.id : undefined}>
                <p className="flex flex-wrap items-baseline gap-x-2">
                  {offer && offer.waived > 0 && <s className="t-body-m text-text-tertiary">{inr(p.fee)}</s>}
                  <span className="reg-serif text-[36px] leading-none text-text-primary tabular-nums" data-plan-price>{inr(price)}</span>
                  <span className="t-body-s text-text-secondary">{life ? "one time" : "a year"}</span>
                </p>
                <p className="t-body-s text-text-secondary">
                  {life ? (years && annual ? `About the cost of ${years} years of ${planShort(annual.name)}. Pay once, never renew.` : "Pay once, never renew.") : `About ${inr(perMonth(p))} a month. Renews every year.`}
                </p>
                {offer && offer.waived > 0 && <p className="t-caption text-status-success">Initial fee waiver: {inr(offer.waived)} off</p>}
              </div>
              {!compact && (
                <ul className="flex flex-col gap-2">
                  {(life ? ["Member for life — no renewal dates", "No renewal reminders or lapses", "Every member service, always"] : ["Every member service for 12 months", "Renew each year to stay active"]).map((t) => (
                    <li key={t} className="t-body-s flex gap-2 text-text-secondary"><Icon name="check" size={16} className="mt-0.5 shrink-0 text-status-success" />{t}</li>
                  ))}
                </ul>
              )}
              <div className="mt-auto flex flex-col gap-2 pt-1">
                {current ? <p className="t-label-m flex min-h-11 items-center gap-2 text-status-success"><Icon name="check-circle" size={18} />Your current plan</p>
                  : offers ? (offer ? <PayButton categoryId={p.id} variant={life ? "primary" : "secondary"} className="w-full">{offer.amount > 0 ? `${offer.purpose === "upgrade" ? "Upgrade" : offer.purpose === "renewal" ? "Renew" : "Pay"} ${inr(offer.amount)}` : "Activate — fee waived"}</PayButton>
                    : <p className="t-body-s text-text-tertiary">Not available for your membership right now.</p>)
                  : browse?.(p)}
                {!current && offer && offer.amount > 0 && p.payUrl && <p className="t-caption text-text-secondary" data-form-note>Opens Cashfree&rsquo;s secure payment form. If it asks for a mobile number, use the one registered with BECCI. Your membership is activated once BECCI confirms the payment.</p>}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="t-caption flex items-center gap-2 text-text-tertiary"><Icon name="lock" size={14} />Secure payment by Cashfree · UPI, cards and net banking · receipt by email</p>
    </div>
  );
}
