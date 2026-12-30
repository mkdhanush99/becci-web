// Invoice PDF for whoever holds the private payment link (the customer). Not indexed, not cached.
import { invoiceByToken, pdfName } from "@/lib/invoices";
import { renderInvoice } from "@/lib/pdf/invoice-pdf";
import { allow, tooMany } from "@/lib/rate-limit";

export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const token = (await params).token;
  const ip = (req.headers.get("x-forwarded-for") || "local").split(",")[0].trim();
  // Rendering is CPU work: bound it per link and per address so a link cannot be used to stall the server.
  if (!allow(`paypdf:${token}`, 10, 60_000) || !allow(`paypdf-ip:${ip}`, 30, 60_000)) return tooMany(60);
  const r = await invoiceByToken(token);
  if (!r) return new Response("Not found", { status: 404, headers: { "x-robots-tag": "noindex" } });
  const bytes = await renderInvoice(r.v, r.memberId);
  const dl = new URL(req.url).searchParams.get("download") === "1";
  return new Response(new Uint8Array(bytes), {
    headers: {
      "content-type": "application/pdf", "content-disposition": `${dl ? "attachment" : "inline"}; filename="${pdfName(r.v)}"`,
      "cache-control": "private, no-store", "x-content-type-options": "nosniff", "x-robots-tag": "noindex, nofollow", "referrer-policy": "no-referrer",
    },
  });
}
