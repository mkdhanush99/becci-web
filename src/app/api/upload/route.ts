import { headers } from "next/headers";
import { clientIp, SITE_CAPS } from "@/lib/client-ip";
import { db } from "@/lib/db";
import { getMember } from "@/lib/auth";
import { saveUpload } from "@/lib/upload";
import { crossSite } from "@/lib/same-origin";

// Private document upload. Logged-in members attach directly; Phase 1 applicants (not yet verified)
// get an unlinked document that is linked to their record after mobile OTP.
export async function POST(req: Request) {
  if (crossSite(req)) return Response.json({ error: "Forbidden" }, { status: 403 });
  const m = await getMember();
  const ip = clientIp(await headers());
  if (!m) {
    const recent = await db.auditLog.count({ where: { actorId: `anon:${ip}`, action: "upload", at: { gt: new Date(Date.now() - 3600_000) } } });
    const site = await db.auditLog.count({ where: { actorId: { startsWith: "anon:" }, action: "upload", at: { gt: new Date(Date.now() - 3600_000) } } });
    if (recent >= 10 || site >= SITE_CAPS.anonUploadsHour()) return Response.json({ error: "Too many uploads. Please try later." }, { status: 429 });
  }
  const fd = await req.formData();
  const kind = String(fd.get("kind") || "other").replace(/[^a-z0-9_]/gi, "").slice(0, 40);
  const label = String(fd.get("label") || "").slice(0, 120);
  let file = "";
  const rule = kind === "business_document" ? { mb: 20, only: ["pdf"] } : ["gallery_photo", "catalogue_photo", "business_logo", "business_cover"].includes(kind) ? { mb: 5, only: ["jpg", "png"] } : { mb: 5, only: undefined };
  if (!m && rule.only) return Response.json({ error: "Sign in required" }, { status: 401 });
  try { file = await saveUpload(fd.get("file"), true, rule.mb, rule.only); } catch (e) { return Response.json({ error: (e as Error).message }, { status: 400 }); }
  const doc = await db.document.create({ data: { memberId: m?.id ?? null, kind, label, file, history: JSON.stringify([{ at: new Date(), status: "UPLOADED" }]) } });
  await db.auditLog.create({ data: { actorId: m?.id ?? `anon:${ip}`, action: "upload", target: `${kind} ${doc.id}` } });
  return Response.json({ id: doc.id });
}
