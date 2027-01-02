// Quotation PDF for the signed-in owner only. ?download=1 saves; otherwise opens in the browser (for printing or sharing).
import { getMember } from "@/lib/auth";
import { getInvoice, pdfName } from "@/lib/invoices";
import { invoicingOpen } from "@/lib/invoicing-access";
import { renderInvoice } from "@/lib/pdf/invoice-pdf";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const m = await getMember();
  if (!m) return new Response("Sign in required", { status: 401 });
  if (!(await invoicingOpen(m, "/quotes"))) return new Response("Not available", { status: 403 });
  const v = await getInvoice(m, (await params).id);
  if (!v || v.kind !== "quote") return new Response("Not found", { status: 404 });
  const bytes = await renderInvoice(v, m.id);
  const dl = new URL(req.url).searchParams.get("download") === "1";
  return new Response(new Uint8Array(bytes), {
    headers: {
      "content-type": "application/pdf", "content-disposition": `${dl ? "attachment" : "inline"}; filename="${pdfName(v)}"`,
      "cache-control": "private, no-store", "x-content-type-options": "nosniff",
    },
  });
}
