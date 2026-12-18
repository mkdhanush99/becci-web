// Community certificate of a verification request: officers with Membership operations access only. Every opening is audited.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { audit, getAdmin } from "@/lib/auth";
import { canSee } from "@/lib/admin-roles";
import { UPLOAD_DIR } from "@/lib/upload";
import { memberInScope } from "@/lib/jurisdiction-server";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const a = await getAdmin();
  if (!a || !canSee(a.adminRole, "operations")) return new Response("Forbidden", { status: 403 });
  const r = await db.communityVerification.findUnique({ where: { id: (await params).id } });
  const doc = r?.docId ? await db.document.findUnique({ where: { id: r.docId } }) : null;
  if (r && !(await memberInScope(a, r.memberId))) { await audit(a.id, "jurisdiction:denied", r.ref, "community certificate"); return new Response("Not found", { status: 404 }); }
  if (!r || !doc || doc.memberId !== r.memberId || !/^[a-f0-9]{32}\.(pdf|jpg|png)$/.test(doc.file)) return new Response("Not found", { status: 404 });
  const ext = doc.file.split(".")[1] as "pdf" | "jpg" | "png";
  try {
    const buf = await readFile(path.join(UPLOAD_DIR, doc.file));
    await audit(a.id, "community_verification:view_doc", r.ref);
    return new Response(new Uint8Array(buf), { headers: { "content-type": { pdf: "application/pdf", jpg: "image/jpeg", png: "image/png" }[ext], "content-disposition": `inline; filename="${r.ref}.${ext}"`, "cache-control": "private, no-store", "x-frame-options": "SAMEORIGIN" } });
  } catch { return new Response("Not found", { status: 404 }); }
}
