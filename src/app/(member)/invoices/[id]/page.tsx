// One invoice: the document, plus download, print, email, paid/unpaid, and edit/delete/issue for drafts.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { canInvoice, getInvoice, getProfile, profileGaps } from "@/lib/invoices";
import { Alert } from "@/design/ui";
import { BackLink, InvoicesFrame, InvoiceStatus, NoAccess } from "../parts";
import { InvoiceSheet } from "../InvoiceSheet";
import { InvoiceActions } from "./InvoiceActions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Invoice" };

export default async function InvoicePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ issued?: string }> }) {
  const m = await requireMember();
  if (!canInvoice(m)) return <NoAccess />;
  const v = await getInvoice(m, (await params).id);
  if (!v) notFound();
  const gaps = v.status === "draft" ? profileGaps(await getProfile(m)) : [];
  const sp = await searchParams;
  return (
    <InvoicesFrame title={v.number ?? "Draft invoice"} active={null} actions={<BackLink href="/invoices" label="All invoices" />}>
      <div className="flex flex-wrap items-center gap-3"><InvoiceStatus s={v.status} />{v.buyer.name && <span className="t-body-m text-text-secondary">{v.buyer.name}</span>}</div>
      {sp.issued === "1" && <Alert tone="success" title={`Invoice ${v.number} issued`}>Download it, print it or email it to your customer.</Alert>}
      <InvoiceActions v={{ id: v.id, status: v.status, number: v.number, total: v.totals.total, invoiceDate: v.invoiceDate, buyerEmail: v.buyer.email, buyerName: v.buyer.name,
        paidAt: v.paidAt, paidNote: v.paidNote, emailedAt: v.emailedAt, emailCount: v.emailCount }} gaps={gaps} />
      <InvoiceSheet v={v} logoUrl={v.seller.logoDoc ? `/api/media/${v.seller.logoDoc}` : null} />
    </InvoicesFrame>
  );
}
