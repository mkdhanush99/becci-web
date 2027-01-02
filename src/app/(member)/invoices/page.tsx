// Invoices (/invoices): history with search and status filters, outstanding and overdue totals.
import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { getProfile, listInvoices, profileGaps, STATUS_TABS } from "@/lib/invoices";
import { invoicingOpen } from "@/lib/invoicing-access";
import { rupees } from "@/lib/gst";
import { Alert, ButtonLink, EmptyState, Icon, StatusPill } from "@/design/ui";
import { InvoicesFrame, InvoiceStatus, NoAccess, Pager } from "./parts";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Invoices" };
const date = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; deleted?: string; page?: string }> }) {
  const m = await requireMember();
  if (!(await invoicingOpen(m))) return <NoAccess />;
  const sp = await searchParams;
  const status = STATUS_TABS.some(([k]) => k === sp.status) ? sp.status! : "all";
  const q = (sp.q ?? "").slice(0, 80);
  const [{ rows, summary, pageInfo }, profile] = await Promise.all([listInvoices(m, { q, status, page: Number(sp.page) || 1 }), getProfile(m)]);
  const gaps = profileGaps(profile);
  const href = (st: string, page = 1) => `/invoices?${new URLSearchParams({ ...(q ? { q } : {}), ...(st !== "all" ? { status: st } : {}), ...(page > 1 ? { page: String(page) } : {}) })}`;

  return (
    <InvoicesFrame title="Invoices" lead="Create GST tax invoices, email them to customers and keep track of what has been paid." active="list"
      actions={<ButtonLink href="/invoices/new" iconLeft="plus">New invoice</ButtonLink>}>
      {sp.deleted === "1" && <Alert tone="success" title="Draft deleted" />}
      {gaps.length > 0 && (
        <Alert tone="warning" title="Add your business details to issue invoices">
          Still needed: {gaps.join(", ")}. <Link href="/invoices/settings" className="font-medium text-text-accent underline">Business details</Link>
        </Alert>
      )}

      <section aria-label="Summary" className="grid gap-3 sm:grid-cols-3">
        {[
          ["Outstanding", rupees(summary.outstanding), `${summary.unpaidCount} unpaid invoice${summary.unpaidCount === 1 ? "" : "s"}`, "outstanding"],
          ["Overdue", String(summary.overdue), summary.overdue ? "Past their due date" : "Nothing overdue", "overdue"],
          [`Paid in FY ${summary.fy}`, rupees(summary.paidThisYear), "Invoices dated this financial year", "paid"],
        ].map(([k, val, sub, key]) => (
          <div key={k} className="rounded-ds-lg border border-border-default bg-bg-surface p-4" data-summary={key}>
            <p className="t-label-m text-text-secondary">{k}</p>
            <p className="t-h2 font-serif4 tabular-nums text-text-primary">{val}</p>
            <p className="t-caption text-text-tertiary">{sub}</p>
          </div>
        ))}
      </section>

      <section aria-labelledby="hist" className="flex flex-col gap-3">
        <h2 id="hist" className="sr-only">Invoice history</h2>
        <form action="/invoices" className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between" role="search">
          <ul className="flex gap-1 overflow-x-auto" aria-label="Filter by status">
            {STATUS_TABS.map(([k, label]) => (
              <li key={k}><Link href={href(k)} aria-current={status === k ? "true" : undefined}
                className={cx("t-label-m block whitespace-nowrap rounded-full border px-3 py-1.5", status === k ? "border-text-accent bg-bg-accent-soft text-text-accent" : "border-border-default text-text-secondary hover:border-border-strong")}>{label}</Link></li>
            ))}
          </ul>
          {status !== "all" && <input type="hidden" name="status" value={status} />}
          <label className="relative block sm:w-[300px]">
            <span className="sr-only">Search invoices</span>
            <Icon name="search" size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary" />
            <input name="q" defaultValue={q} placeholder="Invoice no., customer or item" className="t-body-m h-11 w-full rounded-ds-md border border-border-default bg-bg-surface pl-10 pr-3 text-text-primary placeholder:text-text-tertiary focus:border-border-focus focus:outline-none" />
          </label>
        </form>

        {rows.length ? (
          <ul className="flex flex-col divide-y divide-border-subtle overflow-hidden rounded-ds-lg border border-border-default bg-bg-surface" role="list">
            {rows.map((r) => (
              <li key={r.id} data-invoice-row={r.number ?? r.id} data-status={r.status}>
                <Link href={`/invoices/${r.id}`} className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 px-4 py-3 hover:bg-bg-subtle sm:grid-cols-[150px_1fr_120px_110px_130px] sm:items-center">
                  <span className="t-label-m text-text-primary">{r.number ?? "Draft"}{r.against && <span className="t-caption block font-normal text-text-tertiary">against {r.against}</span>}</span>
                  <span className="t-body-m truncate text-text-primary sm:order-none">{r.customer || <span className="text-text-tertiary">No customer yet</span>}</span>
                  <span className="t-body-s text-text-secondary">{date(r.invoiceDate)}{(r.status === "unpaid" || r.status === "overdue" || r.status === "partial") && <span className="block text-text-tertiary">Due {date(r.dueDate)}</span>}</span>
                  <span className="flex flex-wrap items-center gap-1 justify-self-end sm:justify-self-start"><InvoiceStatus s={r.status} />{r.reported && <span data-reported-badge><StatusPill tone="warning">Payment reported</StatusPill></span>}</span>
                  <span className={`t-label-m col-span-2 tabular-nums sm:col-span-1 sm:text-right ${r.status === "cancelled" ? "text-text-tertiary line-through" : "text-text-primary"}`}>{r.total < 0 ? `− ${rupees(-r.total)}` : rupees(r.total)}{r.credited > 0 && r.status !== "cancelled" && <span className="t-caption block font-normal text-text-tertiary no-underline">{rupees(r.credited)} credited</span>}{r.received > 0 && !["paid", "cancelled"].includes(r.status) && <span className="t-caption block font-normal text-text-tertiary">{rupees(r.received)} received</span>}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : q || status !== "all" ? (
          <EmptyState icon="search" title="No invoices match">Try another search or filter.</EmptyState>
        ) : (
          <EmptyState icon="file-text" title="No invoices yet" action={<ButtonLink href="/invoices/new" iconLeft="plus">Create your first invoice</ButtonLink>}>
            Invoices you create appear here. Drafts stay editable until you issue them.
          </EmptyState>
        )}
        <Pager info={pageInfo} href={(n) => href(status, n)} noun="invoices" />
      </section>
    </InvoicesFrame>
  );
}
