// GET /api/membership/certificate[?member=<id>] — the member's current membership certificate (PDF).
// Only an issued, current certificate is served (issued after approval, payment confirmation and activation);
// see docs/BECCI_CERTIFICATE_ISSUANCE_WORKFLOW.md. Members get their own; operations admins any member in scope.
import { db } from "@/lib/db";
import { getMember } from "@/lib/auth";
import { membershipViewer } from "@/lib/membership-access";
import { certificatePdf, pdfFilename } from "@/lib/certificate-server";

const nope = () => new Response("Not available", { status: 404, headers: { "Cache-Control": "private, no-store" } });

export async function GET(req: Request) {
  const url = new URL(req.url);
  const asked = url.searchParams.get("member");
  const memberId = asked ?? (await getMember())?.id;
  if (!memberId || !(await membershipViewer(memberId))) return nope();
  const c = await db.membershipCertificate.findUnique({ where: { current: memberId } });
  if (!c) return nope();
  const bytes = await certificatePdf(c);
  const disp = url.searchParams.get("inline") === "1" ? "inline" : "attachment";
  return new Response(new Uint8Array(bytes), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `${disp}; filename="${pdfFilename(c)}"`, "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" } });
}
