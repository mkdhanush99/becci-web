// A member's profile photo. Signed-in members and admins see it. Anyone else sees it only when the member chose
// "Profile photo: Public" in Privacy and their Passport is live and public (the photo then appears on that Passport).
import { readFile } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { getAdmin, getMember } from "@/lib/auth";
import { photoOf } from "@/lib/avatar";
import { UPLOAD_DIR } from "@/lib/upload";

const GONE = ["REJECTED", "CANCELLED", "EXPIRED", "OTP_PENDING", "DRAFT", "HOLD"];

function publicPhoto(data: string) {
  try { return JSON.parse(data || "{}")?.bdp?.privacy?.photo === "public"; } catch { return false; }
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  if (!/^[\w-]{6,40}$/.test(id)) return new Response("Not found", { status: 404 });
  const viewer = await getMember();
  const m = await db.member.findUnique({ where: { id }, select: { data: true, status: true, tempNo: true } });
  const ref = m ? photoOf(m.data) : null;
  let open = false;
  if (viewer) {
    if (viewer.role === "admin" && !(await getAdmin())) return new Response("Sign in required", { status: 401 }); // admin sessions need the authenticator step first
    open = !!m && (m.status !== "CANCELLED" || viewer.id === id || viewer.role === "admin");
  } else if (m && publicPhoto(m.data) && m.tempNo && !GONE.includes(m.status)) {
    const p = await db.passport.findUnique({ where: { memberId: id }, select: { status: true, audience: true } });
    open = p?.status === "live" && p.audience === "public";
  } else return new Response("Sign in required", { status: 401 });
  if (!open || !m || !ref) return new Response("Not found", { status: 404 });
  const d = await db.document.findFirst({ where: { id: ref.id, memberId: id, kind: "profile_photo" } });
  if (!d || !/^[a-f0-9]{32}\.(jpg|png)$/.test(d.file)) return new Response("Not found", { status: 404 });
  try {
    return new Response(new Uint8Array(await readFile(path.join(UPLOAD_DIR, d.file))), {
      headers: { "content-type": d.file.endsWith(".png") ? "image/png" : "image/jpeg", "cache-control": viewer ? "private, max-age=86400" : "private, max-age=300", "x-content-type-options": "nosniff" },
    });
  } catch { return new Response("Not found", { status: 404 }); }
}
