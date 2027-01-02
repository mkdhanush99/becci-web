import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { invoicingOpen } from "@/lib/invoicing-access";
import { emptyCustomer, fromIstDate, istDate } from "@/lib/gst";
import { BackLink, InvoicesFrame, NoAccess } from "../parts";
import { InvoiceEditor } from "../InvoiceEditor";
import { editorData } from "../editor-data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "New invoice" };

export default async function NewInvoice({ searchParams }: { searchParams: Promise<{ customer?: string }> }) {
  const m = await requireMember();
  if (!(await invoicingOpen(m))) return <NoAccess />;
  const { profile, seller, customers } = await editorData(m);
  const today = istDate(new Date());
  const want = (await searchParams).customer;
  const pick = customers.find((c) => c.id === want);
  return (
    <InvoicesFrame title="New invoice" active={null} actions={<BackLink href="/invoices" label="All invoices" />}>
      <InvoiceEditor id={null} today={today} customers={customers} seller={seller} initial={{
        customer: pick ?? emptyCustomer(), invoiceDate: today, dueDate: istDate(new Date(fromIstDate(today).getTime() + profile.dueDays * 864e5)),
        placeOfSupply: pick?.stateCode ?? "", reverseCharge: false, notes: "", terms: profile.terms,
        items: [{ description: "", hsn: "", kind: "goods", qty: "1", unit: "NOS", rate: "", discountType: "pct", discount: "", gstRate: seller.gst ? 1800 : 0 }],
      }} />
    </InvoicesFrame>
  );
}
