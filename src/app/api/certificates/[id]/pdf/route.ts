// GET /api/certificates/<id>/pdf[?inline=1] — any certificate in the history (revoked and replaced ones carry a
// clear overlay). Owner member, or an operations admin with the member in scope.
import { db } from "@/lib/db";
import { membershipViewer } from "@/lib/membership-access";
import { certificatePdf, pdfFilename } from "@/lib/certificate-server";

const nope = () => new Response("Not available", { status: 404, headers: { "Cache-Control": "private, no-store" } });

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await db.membershipCertificate.findUnique({ where: { id } });
  if (!c || !(await membershipViewer(c.memberId))) return nope();
  const bytes = await certificatePdf(c);
  const disp = new URL(req.url).searchParams.get("inline") === "1" ? "inline" : "attachment";
  return new Response(new Uint8Array(bytes), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `${disp}; filename="${pdfFilename(c)}"`, "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" } });
}
