// Quotations (/quotes): price offers sent to customers, their answers, and one-tap conversion to an invoice.
import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { getProfile, listQuotes, profileGaps, QUOTE_TABS } from "@/lib/invoices";
import { invoicingOpen } from "@/lib/invoicing-access";
import { rupees } from "@/lib/gst";
import { Alert, ButtonLink, EmptyState, Icon } from "@/design/ui";
import { InvoicesFrame, InvoiceStatus, NoAccess, Pager } from "../invoices/parts";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Quotations" };
const date = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export default async function QuotesPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; deleted?: string; page?: string }> }) {
  const m = await requireMember();
  if (!(await invoicingOpen(m, "/quotes"))) return <NoAccess />;
  const sp = await searchParams;
  const status = QUOTE_TABS.some(([k]) => k === sp.status) ? sp.status! : "all";
  const q = (sp.q ?? "").slice(0, 80);
  const [{ rows, summary, pageInfo }, profile] = await Promise.all([listQuotes(m, { q, status, page: Number(sp.page) || 1 }), getProfile(m)]);
  const gaps = profileGaps(profile);
  const href = (st: string, page = 1) => `/quotes?${new URLSearchParams({ ...(q ? { q } : {}), ...(st !== "all" ? { status: st } : {}), ...(page > 1 ? { page: String(page) } : {}) })}`;

  return (
    <InvoicesFrame title="Quotations" lead="Send a price quotation from your phone. When the customer agrees, turn it into an invoice in one tap." active="quotes"
      actions={<ButtonLink href="/quotes/new" iconLeft="plus">New quotation</ButtonLink>}>
      {sp.deleted === "1" && <Alert tone="success" title="Draft deleted" />}
      {gaps.length > 0 && (
        <Alert tone="warning" title="Add your business details to send quotations">
          Still needed: {gaps.join(", ")}. <Link href="/invoices/settings" className="font-medium text-text-accent underline">Business details</Link>
        </Alert>
      )}

      <section aria-label="Summary" className="grid gap-3 sm:grid-cols-2">
        {[
          ["Waiting for an answer", rupees(summary.open), `${summary.openCount} open quotation${summary.openCount === 1 ? "" : "s"}`, "open"],
          [`Won in FY ${summary.fy}`, rupees(summary.wonThisYear), "Accepted or turned into invoices", "won"],
        ].map(([k, val, sub, key]) => (
          <div key={k} className="rounded-ds-lg border border-border-default bg-bg-surface p-4" data-summary={key}>
            <p className="t-label-m text-text-secondary">{k}</p>
            <p className="t-h2 font-serif4 tabular-nums text-text-primary">{val}</p>
            <p className="t-caption text-text-tertiary">{sub}</p>
          </div>
        ))}
      </section>

      <section aria-labelledby="qhist" className="flex flex-col gap-3">
        <h2 id="qhist" className="sr-only">Quotation history</h2>
        <form action="/quotes" className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between" role="search">
          <ul className="flex gap-1 overflow-x-auto" aria-label="Filter by status">
            {QUOTE_TABS.map(([k, label]) => (
              <li key={k}><Link href={href(k)} aria-current={status === k ? "true" : undefined}
                className={cx("t-label-m block whitespace-nowrap rounded-full border px-3 py-1.5", status === k ? "border-text-accent bg-bg-accent-soft text-text-accent" : "border-border-default text-text-secondary hover:border-border-strong")}>{label}</Link></li>
            ))}
          </ul>
          {status !== "all" && <input type="hidden" name="status" value={status} />}
          <label className="relative block sm:w-[300px]">
            <span className="sr-only">Search quotations</span>
            <Icon name="search" size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary" />
            <input name="q" defaultValue={q} placeholder="Quotation no., customer or item" className="t-body-m h-11 w-full rounded-ds-md border border-border-default bg-bg-surface pl-10 pr-3 text-text-primary placeholder:text-text-tertiary focus:border-border-focus focus:outline-none" />
          </label>
        </form>

        {rows.length ? (
          <ul className="flex flex-col divide-y divide-border-subtle overflow-hidden rounded-ds-lg border border-border-default bg-bg-surface" role="list">
            {rows.map((r) => (
              <li key={r.id} data-quote-row={r.number ?? r.id} data-status={r.status}>
                <Link href={`/quotes/${r.id}`} className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 px-4 py-3 hover:bg-bg-subtle sm:grid-cols-[150px_1fr_140px_110px_130px] sm:items-center">
                  <span className="t-label-m text-text-primary">{r.number ?? "Draft"}</span>
                  <span className="t-body-m truncate text-text-primary">{r.customer || <span className="text-text-tertiary">No customer yet</span>}</span>
                  <span className="t-body-s text-text-secondary">{date(r.invoiceDate)}{(r.status === "sent" || r.status === "expired") && <span className="block text-text-tertiary">Valid until {date(r.dueDate)}</span>}</span>
                  <span className="justify-self-end sm:justify-self-start"><InvoiceStatus s={r.status} /></span>
                  <span className="t-label-m col-span-2 tabular-nums text-text-primary sm:col-span-1 sm:text-right">{rupees(r.total)}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : q || status !== "all" ? (
          <EmptyState icon="search" title="No quotations match">Try another search or filter.</EmptyState>
        ) : (
          <EmptyState icon="file-text" title="No quotations yet" action={<ButtonLink href="/quotes/new" iconLeft="plus">Create your first quotation</ButtonLink>}>
            A quotation tells your customer the price before they order. It does not use an invoice number and is not a bill.
          </EmptyState>
        )}
        <Pager info={pageInfo} href={(n) => href(status, n)} noun="quotations" />
      </section>
    </InvoicesFrame>
  );
}
