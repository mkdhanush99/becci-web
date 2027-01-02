// One invoice: the document, plus download, print, email, paid/unpaid, and edit/delete/issue for drafts.
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireMember } from "@/lib/auth";
import Link from "next/link";
import { creditBlocker, getInvoice, getProfile, profileGaps } from "@/lib/invoices";
import { invoicingOpen } from "@/lib/invoicing-access";
import { rupees } from "@/lib/gst";
import { Alert } from "@/design/ui";
import { BackLink, InvoicesFrame, InvoiceStatus, NoAccess } from "../parts";
import { InvoiceSheet } from "../InvoiceSheet";
import { InvoiceActions } from "./InvoiceActions";
import { PaymentsPanel } from "./PaymentsPanel";
import { listPayments } from "@/lib/invoices";
import QRCode from "qrcode";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Invoice" };

export default async function InvoicePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ issued?: string }> }) {
  const m = await requireMember();
  if (!(await invoicingOpen(m))) return <NoAccess />;
  const v = await getInvoice(m, (await params).id);
  if (!v) notFound();
  if (v.kind === "quote") redirect(`/quotes/${v.id}`);
  const gaps = v.status === "draft" ? profileGaps(await getProfile(m)) : [];
  const sp = await searchParams;
  // PNG, not SVG: some phone browsers and share previews draw the stroked QR SVG blank.
  const qrPng = v.upi ? await QRCode.toDataURL(v.upi, { margin: 2, width: 512, errorCorrectionLevel: "M", color: { dark: "#121826", light: "#ffffff" } }) : null;
  const payments = v.kind === "invoice" && v.issued ? await listPayments(m, v.id) : [];
  return (
    <InvoicesFrame title={v.number ?? "Draft invoice"} active={null} actions={<BackLink href="/invoices" label="All invoices" />}>
      <div className="flex flex-wrap items-center gap-3">
        <InvoiceStatus s={v.status} />
        {v.cancelled && v.kind === "credit" && <InvoiceStatus s="credit" />}
        {v.buyer.name && <span className="t-body-m text-text-secondary">{v.buyer.name}</span>}
        {v.fromQuote && <span className="t-body-m text-text-secondary">· from quotation <Link href={`/quotes/${v.fromQuote.id}`} className="text-text-accent underline">{v.fromQuote.number}</Link></span>}
        {v.original && <span className="t-body-m text-text-secondary">· against <Link href={`/invoices/${v.original.id}`} className="text-text-accent underline">{v.original.number}</Link></span>}
      </div>
      {sp.issued === "1" && <Alert tone="success" title={`${v.kind === "credit" ? "Credit note" : "Invoice"} ${v.number} issued`}>Download it, print it or email it to your customer.</Alert>}
      {v.cancelled && <Alert tone="warning" title={`Cancelled on ${new Date(`${v.cancelled.at}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}`}>{v.cancelled.reason}. The number stays used and is not given to another document.</Alert>}
      <InvoiceActions v={{ id: v.id, status: v.status, number: v.number, total: v.totals.total, invoiceDate: v.invoiceDate, buyerEmail: v.buyer.email, buyerName: v.buyer.name,
        paidAt: v.paidAt, paidNote: v.paidNote, emailedAt: v.emailedAt, emailCount: v.emailCount, kind: v.kind === "credit" ? "credit" : "invoice", cancelled: !!v.cancelled,
        activeCredits: v.credits.filter((c) => !c.cancelled).length, creditBlocked: v.kind === "invoice" && v.issued ? creditBlocker({ kind: v.kind, status: "issued", cancelledAt: v.cancelled ? new Date() : null, fy: v.fy }) : "n/a",
        balance: v.balance }} gaps={gaps} />
      {v.kind === "invoice" && v.issued && (
        <PaymentsPanel v={{ id: v.id, number: v.number ?? "", total: v.totals.total, credited: v.credited, received: v.received, balance: v.balance, invoiceDate: v.invoiceDate,
          cancelled: !!v.cancelled, payLink: v.payLink, upiId: v.seller.upiId, buyerName: v.buyer.name }} payments={payments} />
      )}
      {v.credits.length > 0 && (
        <section aria-labelledby="cns" className="flex flex-col gap-2">
          <h2 id="cns" className="t-h3 text-text-primary">Credit notes</h2>
          <ul className="flex flex-col divide-y divide-border-subtle overflow-hidden rounded-ds-lg border border-border-default bg-bg-surface" role="list">
            {v.credits.map((c) => (
              <li key={c.id} data-credit-row={c.number}>
                <Link href={`/invoices/${c.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-bg-subtle">
                  <span className="t-label-m text-text-primary">{c.number}</span>
                  <span className="t-body-s text-text-secondary">{new Date(`${c.date}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}</span>
                  {c.cancelled && <InvoiceStatus s="cancelled" />}
                  <span className={`t-label-m ml-auto tabular-nums ${c.cancelled ? "text-text-tertiary line-through" : "text-text-primary"}`}>− {rupees(c.total)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <InvoiceSheet v={v} qrPng={qrPng} logoUrl={v.seller.logoDoc ? `/api/media/${v.seller.logoDoc}` : null} />
    </InvoicesFrame>
  );
}
