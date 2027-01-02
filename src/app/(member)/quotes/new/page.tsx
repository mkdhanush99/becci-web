import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { invoicingOpen } from "@/lib/invoicing-access";
import { emptyCustomer, fromIstDate, istDate } from "@/lib/gst";
import { BackLink, InvoicesFrame, NoAccess } from "../../invoices/parts";
import { InvoiceEditor } from "../../invoices/InvoiceEditor";
import { editorData } from "../../invoices/editor-data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "New quotation" };

export default async function NewQuote({ searchParams }: { searchParams: Promise<{ customer?: string }> }) {
  const m = await requireMember();
  if (!(await invoicingOpen(m, "/quotes"))) return <NoAccess />;
  const { profile, seller, customers } = await editorData(m);
  const today = istDate(new Date());
  const want = (await searchParams).customer;
  const pick = customers.find((c) => c.id === want);
  return (
    <InvoicesFrame title="New quotation" active={null} actions={<BackLink href="/quotes" label="All quotations" />}>
      <InvoiceEditor kind="quote" id={null} today={today} customers={customers} seller={seller} initial={{
        customer: pick ?? emptyCustomer(), invoiceDate: today, dueDate: istDate(new Date(fromIstDate(today).getTime() + 15 * 864e5)),
        placeOfSupply: pick?.stateCode ?? "", reverseCharge: false, notes: "", terms: profile.terms,
        items: [{ description: "", hsn: "", kind: "goods", qty: "1", unit: "NOS", rate: "", discountType: "pct", discount: "", gstRate: seller.gst ? 1800 : 0 }],
      }} />
    </InvoicesFrame>
  );
}
