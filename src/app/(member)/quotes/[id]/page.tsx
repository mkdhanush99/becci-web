// One quotation: the document, plus share, email, download, the customer's answer and conversion to an invoice.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { getInvoice, getProfile, profileGaps } from "@/lib/invoices";
import { invoicingOpen } from "@/lib/invoicing-access";
import { rupees } from "@/lib/gst";
import { Alert } from "@/design/ui";
import { BackLink, InvoicesFrame, InvoiceStatus, NoAccess } from "../../invoices/parts";
import { InvoiceSheet } from "../../invoices/InvoiceSheet";
import { QuoteActions } from "./QuoteActions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Quotation" };
const nice = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export default async function QuotePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ issued?: string }> }) {
  const m = await requireMember();
  if (!(await invoicingOpen(m, "/quotes"))) return <NoAccess />;
  const v = await getInvoice(m, (await params).id);
  if (!v) notFound();
  if (v.kind !== "quote") redirect(`/invoices/${v.id}`);
  const gaps = v.status === "draft" ? profileGaps(await getProfile(m)) : [];
  const sp = await searchParams;
  return (
    <InvoicesFrame title={v.number ?? "Draft quotation"} active={null} actions={<BackLink href="/quotes" label="All quotations" />}>
      <div className="flex flex-wrap items-center gap-3">
        <InvoiceStatus s={v.status} />
        {v.buyer.name && <span className="t-body-m text-text-secondary">{v.buyer.name}</span>}
        {v.status !== "draft" && <span className="t-body-m text-text-secondary">· valid until {nice(v.dueDate)}</span>}
        {v.convertedTo && <span className="t-body-m text-text-secondary">· invoice <Link href={`/invoices/${v.convertedTo.id}`} className="text-text-accent underline">{v.convertedTo.number ?? "draft"}</Link></span>}
      </div>
      {sp.issued === "1" && <Alert tone="success" title={`Quotation ${v.number} is ready`}>Share it on WhatsApp, email it or download the PDF.</Alert>}
      <QuoteActions v={{ id: v.id, status: v.status, number: v.number, total: v.totals.total, totalText: rupees(v.totals.total), validUntil: nice(v.dueDate), buyerEmail: v.buyer.email, buyerName: v.buyer.name,
        business: v.seller.name, emailedAt: v.emailedAt, emailCount: v.emailCount, convertedId: v.convertedTo?.id ?? null }} gaps={gaps} />
      <InvoiceSheet v={v} qrPng={null} logoUrl={v.seller.logoDoc ? `/api/media/${v.seller.logoDoc}` : null} />
    </InvoicesFrame>
  );
}
