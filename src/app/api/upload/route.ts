import { headers } from "next/headers";
import { db } from "@/lib/db";
import { getMember } from "@/lib/auth";
import { saveUpload } from "@/lib/upload";

// Private document upload. Logged-in members attach directly; Phase 1 applicants (not yet verified)
// get an unlinked document that is linked to their record after mobile OTP.
export async function POST(req: Request) {
  const m = await getMember();
  const ip = ((await headers()).get("x-forwarded-for") || "local").split(",")[0].trim();
  const actor = m?.id ?? `anon:${ip}`;
  const recent = await db.auditLog.count({ where: { actorId: actor, action: "upload", at: { gt: new Date(Date.now() - 3600_000) } } });
  if (recent >= (m ? 30 : 10)) return Response.json({ error: "Too many uploads. Please try later." }, { status: 429 });
  const fd = await req.formData();
  const kind = String(fd.get("kind") || "other").replace(/[^a-z0-9_]/gi, "").slice(0, 40);
  const label = String(fd.get("label") || "").slice(0, 120);
  let file = "";
  try { file = await saveUpload(fd.get("file"), true); } catch (e) { return Response.json({ error: (e as Error).message }, { status: 400 }); }
  const doc = await db.document.create({ data: { memberId: m?.id ?? null, kind, label, file, history: JSON.stringify([{ at: new Date(), status: "UPLOADED" }]) } });
  await db.auditLog.create({ data: { actorId: m?.id ?? `anon:${ip}`, action: "upload", target: `${kind} ${doc.id}` } });
  return Response.json({ id: doc.id });
}
