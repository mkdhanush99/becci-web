import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { draftForEdit } from "@/lib/invoices";
import { invoicingOpen } from "@/lib/invoicing-access";
import { istDate } from "@/lib/gst";
import { Alert } from "@/design/ui";
import { BackLink, InvoicesFrame, NoAccess } from "../../parts";
import { InvoiceEditor } from "../../InvoiceEditor";
import { editorData } from "../../editor-data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Edit draft invoice" };

export default async function EditInvoice({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const m = await requireMember();
  if (!(await invoicingOpen(m))) return <NoAccess />;
  const { id } = await params;
  if (await db.invoice.findFirst({ where: { id, memberId: m.id, kind: "quote" }, select: { id: true } })) redirect(`/quotes/${id}/edit`);
  const d = await draftForEdit(m, id);
  if (!d) {
    if (await db.invoice.findFirst({ where: { id, memberId: m.id }, select: { id: true } })) redirect(`/invoices/${id}`);
    notFound();
  }
  const { seller, customers } = await editorData(m);
  return (
    <InvoicesFrame title="Edit draft invoice" active={null} actions={<BackLink href={`/invoices/${id}`} label="Back to draft" />}>
      {(await searchParams).saved === "1" && <Alert tone="success" title="Draft saved">Keep editing, or issue it when it is ready.</Alert>}
      <InvoiceEditor id={id} today={istDate(new Date())} customers={customers} seller={seller} initial={d} />
    </InvoicesFrame>
  );
}
