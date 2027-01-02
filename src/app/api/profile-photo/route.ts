// Upload (POST) or remove (DELETE) the signed-in member's profile photo. The browser crops and scales it to a
// square first; the server checks type, size and file signature, keeps one photo per member and audits the change.
import { unlink } from "node:fs/promises";
import { saveMemberData } from "@/lib/save-json";
import path from "node:path";
import { db } from "@/lib/db";
import { audit, getMember } from "@/lib/auth";
import { saveUpload, UPLOAD_DIR } from "@/lib/upload";
import { crossSite } from "@/lib/same-origin";

async function dropOld(memberId: string, keep?: string) {
  const old = await db.document.findMany({ where: { memberId, kind: "profile_photo", ...(keep ? { id: { not: keep } } : {}) } });
  for (const d of old) {
    await db.document.deleteMany({ where: { id: d.id } }); // another upload at the same moment may have removed it already
    if (/^[a-f0-9]{32}\.(jpg|png)$/.test(d.file)) await unlink(path.join(UPLOAD_DIR, d.file)).catch(() => {});
  }
}
async function setRef(memberId: string, data: string, photo: { id: string; v: number } | null) {
  let parsed: { bdp?: Record<string, unknown> } & Record<string, unknown> = {};
  try { parsed = JSON.parse(data || "{}"); } catch { parsed = {}; }
  const bdp = { ...(parsed.bdp ?? {}) };
  if (photo) bdp.photo = photo; else delete bdp.photo;
  await saveMemberData(memberId, data, { ...parsed, bdp });
}

export async function POST(req: Request) {
  if (crossSite(req)) return Response.json({ error: "Forbidden" }, { status: 403 });
  const m = await getMember();
  if (!m) return Response.json({ error: "Sign in first." }, { status: 401 });
  const recent = await db.auditLog.count({ where: { actorId: m.id, action: "profile.photo_set", at: { gt: new Date(Date.now() - 3600e3) } } });
  if (recent >= 20) return Response.json({ error: "Too many changes. Try again later." }, { status: 429 });
  let file = "";
  try { file = await saveUpload((await req.formData()).get("file"), true, 2, ["jpg", "png"]); } catch (e) { return Response.json({ error: (e as Error).message }, { status: 400 }); }
  const doc = await db.document.create({ data: { memberId: m.id, kind: "profile_photo", label: "Profile photo", file, history: JSON.stringify([{ at: new Date(), status: "UPLOADED" }]) } });
  const v = Date.now();
  await setRef(m.id, m.data, { id: doc.id, v });
  await dropOld(m.id, doc.id);
  await audit(m.id, "profile.photo_set", m.id);
  return Response.json({ ok: true, url: `/api/avatar/${m.id}?v=${v}` });
}

export async function DELETE(req: Request) {
  if (crossSite(req)) return Response.json({ error: "Forbidden" }, { status: 403 });
  const m = await getMember();
  if (!m) return Response.json({ error: "Sign in first." }, { status: 401 });
  await setRef(m.id, m.data, null);
  await dropOld(m.id);
  await audit(m.id, "profile.photo_removed", m.id);
  return Response.json({ ok: true });
}
