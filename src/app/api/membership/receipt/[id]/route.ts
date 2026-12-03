// GET /api/membership/receipt/<paymentId> — the payment record PDF (voided records carry a VOID mark).
import { db } from "@/lib/db";
import { registrationId } from "@/lib/bdp";
import { METHODS, PURPOSES, formatMemberNo, type Method, type Purpose } from "@/lib/membership";
import { membershipViewer } from "@/lib/membership-access";
import { renderReceipt } from "@/lib/pdf/membership-pdf";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const p = await db.payment.findUnique({ where: { id: (await params).id } });
  if (!p || !(await membershipViewer(p.memberId))) return new Response("Not available", { status: 404 });
  const m = await db.member.findUnique({ where: { id: p.memberId }, select: { name: true, memberNo: true, tempNo: true, data: true, submittedAt: true, createdAt: true } });
  if (!m) return new Response("Not available", { status: 404 });
  const reg = (() => { try { return JSON.parse(m.data || "{}").reg ?? {}; } catch { return {}; } })();
  const r = await renderReceipt({
    receiptNo: p.receiptNo, name: m.name, memberRef: formatMemberNo(m.memberNo) ?? registrationId(m.tempNo, reg.state ?? "", m.submittedAt ?? m.createdAt),
    amount: p.amount, method: METHODS[p.method as Method] ?? p.method, reference: p.reference, purpose: PURPOSES[p.purpose as Purpose] ?? p.purpose,
    paidOn: p.paidOn, periodFrom: p.periodFrom, periodTo: p.periodTo, note: p.note, recordedOn: p.createdAt, voided: p.voidedAt ? { on: p.voidedAt, reason: p.voidReason } : null,
  });
  return new Response(new Uint8Array(r.bytes), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${p.receiptNo}.pdf"`, "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" } });
}
