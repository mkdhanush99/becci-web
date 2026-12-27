// Business tab: the member's workspace. Existing services only (TAB_SECTIONS.business), with real counts where the
// app records them and the create actions that already exist.
import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { canInvoice } from "@/lib/invoices";
import { getOff } from "@/lib/visibility-server";
import { linkOff } from "@/lib/visibility";
import { tabSections } from "@/lib/services";
import { AppHero, CountNote, TabHub } from "@/design/app";
import { Icon } from "@/design/ui";
import type { IconName } from "@/design/icon-data";

export const metadata: Metadata = { title: "Business" };
export const dynamic = "force-dynamic";

const ACTIONS: { label: string; href: string; icon: IconName }[] = [
  { label: "New invoice", href: "/invoices/new", icon: "file-text" },
  { label: "New quotation", href: "/quotes/new", icon: "file-text" },
  { label: "Add a business", href: "/businesses/new", icon: "building" },
  { label: "Invite a visitor", href: "/visitors", icon: "user" },
];

export default async function BusinessTab() {
  const m = await requireMember();
  const off = await getOff();
  const isOff = (h: string) => linkOff(h, off);
  const invoicing = canInvoice(m);
  const [unpaid, reports, businesses] = await Promise.all([
    invoicing ? db.invoice.count({ where: { memberId: m.id, kind: "invoice", status: "issued", cancelledAt: null, paidAt: null } }).catch(() => 0) : 0,
    invoicing ? db.invoicePayment.count({ where: { status: "pending", invoice: { memberId: m.id } } }).catch(() => 0) : 0,
    db.business.count({ where: { memberId: m.id } }).catch(() => -1),
  ]);
  const sections = tabSections("business", isOff);
  const actions = ACTIONS.filter((a) => !isOff(a.href) && (invoicing || !/invoices|quotes/.test(a.href)));
  return (
    <main className="mx-auto flex w-full max-w-[1200px] flex-col gap-8 px-4 pb-16 pt-4 sm:px-6 lg:px-8 lg:pt-8" data-business-tab>
      <AppHero kicker="Business" title="Your business workspace" line="Your business profile, catalogue, invoices and quotations, and how your business is growing with BECCI.">
        <div className="app-scroll -mx-1 flex gap-2 overflow-x-auto px-1 pb-1" data-business-actions>
          {actions.map((a) => (
            <Link key={a.href} href={a.href} className="app-press t-label-m inline-flex min-h-12 shrink-0 items-center gap-2 rounded-full bg-text-on-inverse/10 px-4 text-text-on-inverse hover:bg-text-on-inverse/15">
              <Icon name={a.icon} size={18} className="text-signature-gold" />{a.label}
            </Link>
          ))}
        </div>
      </AppHero>
      {businesses === 0 && !isOff("/businesses/new") && (
        <Link href="/businesses/new" className="app-press flex min-h-16 items-center gap-3 rounded-[18px] border border-dashed border-border-strong/60 bg-bg-surface px-4 py-3" data-business-empty>
          <Icon name="building" size={22} className="shrink-0 text-text-accent" />
          <span className="flex min-w-0 flex-1 flex-col"><span className="t-body-m-strong text-text-primary">Add your business</span><span className="t-body-s text-text-secondary">Name, category and description. It powers your Passport, catalogue and invoices.</span></span>
          <Icon name="arrow-right" size={18} className="shrink-0 text-text-accent" />
        </Link>
      )}
      <TabHub sections={sections} counts={{
        invoices: <><CountNote n={unpaid} word="unpaid" /><CountNote n={reports} word={`payment${reports === 1 ? "" : "s"} to confirm`} /></>,
      }} />
    </main>
  );
}
