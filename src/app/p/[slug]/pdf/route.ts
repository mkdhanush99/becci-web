// S2 "Save PDF" for visitors — only when the owner turned on "Allow public PDF download" (S4).
// The PDF is rendered from the same server-filtered view the visitor is allowed to see.
import { visitorPassportPdf } from "@/lib/passport";

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const r = await visitorPassportPdf((await params).slug);
  if (!r) return new Response("Not available", { status: 404, headers: { "X-Robots-Tag": "noindex" } });
  return new Response(new Uint8Array(r.bytes), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${r.filename}"`, "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" },
  });
}
