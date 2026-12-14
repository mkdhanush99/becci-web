// A member's profile photo. Signed-in members and admins only — never public.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { getAdmin, getMember } from "@/lib/auth";
import { photoOf } from "@/lib/avatar";
import { UPLOAD_DIR } from "@/lib/upload";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const viewer = await getMember();
  if (!viewer) return new Response("Sign in required", { status: 401 });
  if (viewer.role === "admin" && !(await getAdmin())) return new Response("Sign in required", { status: 401 }); // admin sessions need the authenticator step first
  const id = (await params).id;
  if (!/^[\w-]{6,40}$/.test(id)) return new Response("Not found", { status: 404 });
  const m = await db.member.findUnique({ where: { id }, select: { data: true, status: true } });
  const ref = m ? photoOf(m.data) : null;
  if (!m || !ref || (m.status === "CANCELLED" && viewer.id !== id && viewer.role !== "admin")) return new Response("Not found", { status: 404 });
  const d = await db.document.findFirst({ where: { id: ref.id, memberId: id, kind: "profile_photo" } });
  if (!d || !/^[a-f0-9]{32}\.(jpg|png)$/.test(d.file)) return new Response("Not found", { status: 404 });
  try {
    return new Response(new Uint8Array(await readFile(path.join(UPLOAD_DIR, d.file))), {
      headers: { "content-type": d.file.endsWith(".png") ? "image/png" : "image/jpeg", "cache-control": "private, max-age=86400", "x-content-type-options": "nosniff" },
    });
  } catch { return new Response("Not found", { status: 404 }); }
}
