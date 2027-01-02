import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { draftForEdit } from "@/lib/invoices";
import { invoicingOpen } from "@/lib/invoicing-access";
import { istDate } from "@/lib/gst";
import { Alert } from "@/design/ui";
import { BackLink, InvoicesFrame, NoAccess } from "../../../invoices/parts";
import { InvoiceEditor } from "../../../invoices/InvoiceEditor";
import { editorData } from "../../../invoices/editor-data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Edit draft quotation" };

export default async function EditQuote({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const m = await requireMember();
  if (!(await invoicingOpen(m, "/quotes"))) return <NoAccess />;
  const { id } = await params;
  const row = await db.invoice.findFirst({ where: { id, memberId: m.id }, select: { kind: true, status: true } });
  if (!row) notFound();
  if (row.kind !== "quote") redirect(`/invoices/${id}/edit`);
  const d = await draftForEdit(m, id);
  if (!d) redirect(`/quotes/${id}`);
  const { seller, customers } = await editorData(m);
  return (
    <InvoicesFrame title="Edit draft quotation" active={null} actions={<BackLink href={`/quotes/${id}`} label="Back to draft" />}>
      {(await searchParams).saved === "1" && <Alert tone="success" title="Draft saved">Keep editing, or send it when it is ready.</Alert>}
      <InvoiceEditor kind="quote" id={id} today={istDate(new Date())} customers={customers} seller={seller} initial={d} />
    </InvoicesFrame>
  );
}
