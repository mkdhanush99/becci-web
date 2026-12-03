// GET /api/membership/certificate[?member=<id>] — the membership certificate PDF for an active member.
import { db } from "@/lib/db";
import { getMember } from "@/lib/auth";
import { formatMemberNo } from "@/lib/membership";
import { membershipViewer } from "@/lib/membership-access";
import { renderCertificate } from "@/lib/pdf/membership-pdf";

const nope = () => new Response("Not available", { status: 404, headers: { "Cache-Control": "private, no-store" } });

export async function GET(req: Request) {
  const asked = new URL(req.url).searchParams.get("member");
  const memberId = asked ?? (await getMember())?.id;
  if (!memberId || !(await membershipViewer(memberId))) return nope();
  const m = await db.member.findUnique({ where: { id: memberId }, select: { name: true, status: true, memberNo: true, memberSince: true, validFrom: true, validUntil: true, certificateAt: true, category: { select: { name: true } } } });
  // Only an active, numbered membership has a certificate.
  if (!m || m.status !== "ACTIVE" || !m.memberNo) return nope();
  const r = await renderCertificate({ name: m.name, memberNo: formatMemberNo(m.memberNo)!, category: m.category?.name ?? null, memberSince: m.memberSince ?? m.certificateAt ?? new Date(), validFrom: m.validFrom, validUntil: m.validUntil, issuedOn: new Date() });
  return new Response(new Uint8Array(r.bytes), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="becci-membership-certificate-${formatMemberNo(m.memberNo)}.pdf"`, "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" } });
}
