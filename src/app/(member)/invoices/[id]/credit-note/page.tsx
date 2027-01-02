// Issue a credit note against an issued invoice (returns, discounts after sale, corrections).
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { creditForm } from "@/lib/invoices";
import { invoicingOpen } from "@/lib/invoicing-access";
import { istDate } from "@/lib/gst";
import { Alert } from "@/design/ui";
import { BackLink, InvoicesFrame, NoAccess } from "../../parts";
import { CreditNoteForm } from "./CreditNoteForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Credit note" };

export default async function CreditNotePage({ params }: { params: Promise<{ id: string }> }) {
  const m = await requireMember();
  if (!(await invoicingOpen(m))) return <NoAccess />;
  const f = await creditForm(m, (await params).id);
  if (!f) notFound();
  return (
    <InvoicesFrame title="Issue a credit note" lead={`Against invoice ${f.number || "—"} to ${f.buyer}. Tax is reversed at each line's original GST rate.`} active={null}
      actions={<BackLink href={`/invoices/${f.id}`} label={`Back to ${f.number || "invoice"}`} />}>
      {f.blocker ? <Alert tone="warning" title="A credit note cannot be issued">{f.blocker}</Alert>
        : <CreditNoteForm f={{ ...f, lines: f.lines.map((l) => ({ ...l })) }} today={istDate(new Date())} />}
    </InvoicesFrame>
  );
}
