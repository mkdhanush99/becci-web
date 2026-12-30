// S2 "Save PDF" for visitors — only when the owner turned on "Allow public PDF download" (S4).
// The PDF is rendered from the same server-filtered view the visitor is allowed to see.
import { visitorPassportPdf } from "@/lib/passport";
import { allow, tooMany } from "@/lib/rate-limit";

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug;
  const ip = (req.headers.get("x-forwarded-for") || "local").split(",")[0].trim();
  if (!allow(`ppdf:${slug}`, 10, 60_000) || !allow(`ppdf-ip:${ip}`, 30, 60_000)) return tooMany(60);
  const r = await visitorPassportPdf(slug);
  if (!r) return new Response("Not available", { status: 404, headers: { "X-Robots-Tag": "noindex" } });
  return new Response(new Uint8Array(r.bytes), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${r.filename}"`, "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" },
  });
}
