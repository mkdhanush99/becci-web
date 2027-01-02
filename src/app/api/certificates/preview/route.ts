// GET /api/certificates/preview?member=<id> — admin-only SPECIMEN of the certificate the member would receive now.
// Clearly marked as a preview; it has no certificate number or verification token and is never emailed.
import { getAdmin } from "@/lib/auth";
import { canSee } from "@/lib/admin-roles";
import { memberInScope } from "@/lib/jurisdiction-server";
import { specimenPdf } from "@/lib/certificate-server";

const nope = () => new Response("Not available", { status: 404, headers: { "Cache-Control": "private, no-store" } });

export async function GET(req: Request) {
  const memberId = new URL(req.url).searchParams.get("member") ?? "";
  const a = await getAdmin();
  if (!a || !canSee(a.adminRole, "operations") || !memberId || !(await memberInScope(a, memberId))) return nope();
  const bytes = await specimenPdf(memberId);
  if (!bytes) return nope();
  return new Response(new Uint8Array(bytes), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="BECCI-certificate-PREVIEW.pdf"`, "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" } });
}
