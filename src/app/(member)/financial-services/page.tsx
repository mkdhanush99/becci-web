// Financial Services: members apply for financial products as customers on BECCI's IndiaSales storefront
// (GroMo, BECCI's financial services partner). Admins choose which categories appear (/admin/financial-services).
import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { FINANCE_CATEGORIES, enabledFinance, storefront } from "@/lib/gromo";
import { Card, Icon, MemberPage, StatusPill } from "@/design/ui";
import type { IconName } from "@/design/icon-data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Financial Services" };

export default async function FinancialServicesPage() {
  await requireMember();
  const sf = storefront();
  const on = sf ? await enabledFinance() : [];
  const cats = on.map((s) => FINANCE_CATEGORIES.find((c) => c.slug === s)!).filter(Boolean);

  return (
    <MemberPage crumb="Financial Services" title="Financial Services" wide
      lead="Apply for loans, cards and accounts from banks and lenders through IndiaSales by GroMo, BECCI’s financial services partner.">
      {!sf || !cats.length ? (
        <Card className="flex max-w-[640px] flex-col gap-2 p-6" data-finance-unavailable>
          <h2 className="t-h4 text-text-primary">Not available yet</h2>
          <p className="t-body-m text-text-secondary">Financial products will appear here once BECCI switches them on.</p>
        </Card>
      ) : (
        <div className="flex flex-col gap-6" data-financial-services>
          {sf.env === "staging" && <StatusPill tone="warning" className="w-fit">Test environment</StatusPill>}
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {cats.map((c) => (
              <li key={c.slug}>
                <Link href={`/financial-services/apply/${c.slug}`} target="_blank" rel="noopener noreferrer" prefetch={false} data-finance-category={c.slug}
                  className="card-ds group flex h-full min-h-[148px] flex-col gap-3 rounded-ds-lg border border-border-default bg-bg-surface p-5 hover:border-border-strong">
                  <span className="flex size-10 items-center justify-center rounded-ds-md bg-bg-subtle text-action-primary"><Icon name={c.icon as IconName} size={20} /></span>
                  <span className="flex flex-1 flex-col gap-1">
                    <span className="t-h4 text-text-primary">{c.label}</span>
                    <span className="t-body-s text-text-secondary">{c.blurb}</span>
                  </span>
                  <span className="t-label-m inline-flex items-center gap-1 text-action-primary">Compare and apply<Icon name="arrow-right" size={16} /></span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="t-body-s max-w-[720px] text-text-tertiary">
            Opens IndiaSales in a new tab. You enter your own details and give consent there; BECCI doesn’t share your information.
            Offers, approval and terms are set by the bank or lender.
          </p>
        </div>
      )}
    </MemberPage>
  );
}
