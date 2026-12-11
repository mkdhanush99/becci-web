// Supporting documents of the growth features. Access is checked per scope on every request:
//   opportunity: members who can see the opportunity (only documents shared with consent), moderators;
//   consortium: the uploader, and accepted participants for documents shared with consent; moderators;
//   outcome evidence: the outcome's owner; operations admins within their jurisdiction;
// Admin openings are audited. Anything not allowed is a 404 (no hint that the document exists).
import { readFile } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { audit, getAdmin, getMember } from "@/lib/auth";
import { canSee } from "@/lib/admin-roles";
import { UPLOAD_DIR } from "@/lib/upload";
import { mayAct } from "@/lib/growth-policy";
import { canView } from "@/lib/exchange-opportunity";
import { memberInScope } from "@/lib/jurisdiction-server";

const NF = () => new Response("Not found", { status: 404 });

async function allowed(g: { scope: string; scopeId: string; consentAt: Date | null; uploadedBy: string }): Promise<{ ok: boolean; adminId?: string }> {
  const a = await getAdmin();
  if (a) {
    if ((g.scope === "opportunity" || g.scope === "consortium") && canSee(a.adminRole, "moderation")) return { ok: true, adminId: a.id };
    if (g.scope === "outcome" && canSee(a.adminRole, "operations")) {
      const o = await db.businessOutcome.findUnique({ where: { id: g.scopeId }, select: { memberId: true } });
      return { ok: !!o && (await memberInScope(a, o.memberId)), adminId: a.id };
    }
    return { ok: false };
  }
  const m = await getMember();
  if (!m) return { ok: false };
  if (g.scope === "opportunity") {
    const o = await db.opportunity.findUnique({ where: { id: g.scopeId } });
    if (!o) return { ok: false };
    if (o.ownerId === m.id) return { ok: true };
    const responded = !!(await db.opportunityResponse.findUnique({ where: { opportunityId_memberId: { opportunityId: o.id, memberId: m.id } } }));
    return { ok: !!g.consentAt && canView(o, { id: m.id, active: mayAct(m), responded }) };
  }
  if (g.scope === "consortium") {
    if (g.uploadedBy === m.id) return { ok: true };
    const p = await db.consortiumMember.findUnique({ where: { consortiumId_memberId: { consortiumId: g.scopeId, memberId: m.id } } });
    return { ok: !!g.consentAt && p?.status === "accepted" };
  }
  if (g.scope === "outcome") {
    const o = await db.businessOutcome.findUnique({ where: { id: g.scopeId }, select: { memberId: true } });
    return { ok: !!o && o.memberId === m.id };
  }
  return { ok: false };
}

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await db.growthDocument.findUnique({ where: { id: (await params).id } });
  if (!g) return NF();
  const r = await allowed(g);
  if (!r.ok) return NF();
  const doc = await db.document.findUnique({ where: { id: g.documentId } });
  if (!doc || !/^[a-f0-9]{32}\.(pdf|jpg|png)$/.test(doc.file)) return NF();
  const ext = doc.file.split(".")[1] as "pdf" | "jpg" | "png";
  try {
    const buf = await readFile(path.join(UPLOAD_DIR, doc.file));
    if (r.adminId) await audit(r.adminId, `growth_doc:view`, `${g.scope}:${g.scopeId}`, g.label);
    return new Response(new Uint8Array(buf), { headers: { "content-type": { pdf: "application/pdf", jpg: "image/jpeg", png: "image/png" }[ext], "content-disposition": `inline; filename="document.${ext}"`, "cache-control": "private, no-store", "x-content-type-options": "nosniff", "x-frame-options": "SAMEORIGIN" } });
  } catch { return NF(); }
}
