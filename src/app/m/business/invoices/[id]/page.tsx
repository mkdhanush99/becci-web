// Mobile invoice / credit note: balance first, the one next action, then the document. Same server data and
// actions as /invoices/[id]; credit notes still open the full page (rare, many fields).
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { creditBlocker, getInvoice, getProfile, listPayments, profileGaps } from "@/lib/invoices";
import { invoicingOpen } from "@/lib/invoicing-access";
import { DocPaper } from "@/mobile/DocPaper";
import { InnerHead, InnerTop } from "@/mobile/InnerTop";
import { InvoiceActionsM } from "./InvoiceActionsM";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Invoice" };

export default async function MobileInvoice({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ issued?: string }> }) {
  const m = await requireMember();
  if (!(await invoicingOpen(m))) redirect("/m/business");
  const v = await getInvoice(m, (await params).id);
  if (!v) notFound();
  if (v.kind === "quote") redirect(`/m/business/quotes/${v.id}`);
  const [gaps, payments] = await Promise.all([
    v.status === "draft" ? getProfile(m).then(profileGaps) : Promise.resolve([] as string[]),
    v.kind === "invoice" && v.issued ? listPayments(m, v.id) : Promise.resolve([]),
  ]);
  const sp = await searchParams;
  const title = v.number ?? (v.kind === "credit" ? "Draft credit note" : "Draft invoice");
  return (
    <div className="pb-6" data-flow>
      <InnerTop back="/m/business/invoices" backLabel="All invoices" title={title} />
      <InnerHead id="doc-h" over={v.kind === "credit" ? "Credit note" : "Invoice"} title={title}>{v.buyer.name || "No customer yet"}</InnerHead>
      <div className="rise-sheet">
      <InvoiceActionsM
        issuedNow={sp.issued === "1"}
        v={{ id: v.id, kind: v.kind === "credit" ? "credit" : "invoice", status: v.status, number: v.number, total: v.totals.total, invoiceDate: v.invoiceDate, dueDate: v.dueDate,
          buyerEmail: v.buyer.email, buyerName: v.buyer.name, paidAt: v.paidAt, paidNote: v.paidNote, emailedAt: v.emailedAt, emailCount: v.emailCount,
          cancelled: v.cancelled, credited: v.credited, received: v.received, balance: v.balance, payLink: v.payLink, upiId: v.seller.upiId,
          creditBlocked: v.kind === "invoice" && v.issued ? creditBlocker({ kind: v.kind, status: "issued", cancelledAt: v.cancelled ? new Date() : null, fy: v.fy }) : "n/a",
          activeCredits: v.credits.filter((c) => !c.cancelled).length, original: v.original, fromQuote: v.fromQuote,
          credits: v.credits }}
        payments={payments} gaps={gaps}
      >
        <DocPaper v={v} />
      </InvoiceActionsM>
      </div>
    </div>
  );
}
