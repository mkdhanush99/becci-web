// Owner-only preview of the member's own business images (logo, cover, catalogue photos).
// Not public: public display waits for file checking (Figma Upload tile note).
import { readFile } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { getMember } from "@/lib/auth";
import { UPLOAD_DIR } from "@/lib/upload";

const KINDS = ["catalogue_photo", "business_logo", "business_cover", "gallery_photo", "business_document"];

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const m = await getMember();
  if (!m) return new Response("Sign in required", { status: 401 });
  const d = await db.document.findFirst({ where: { id: (await params).id, memberId: m.id, kind: { in: KINDS } } });
  if (!d || !/^[a-f0-9]{32}\.(jpg|png|pdf)$/.test(d.file)) return new Response("Not found", { status: 404 });
  try {
    const type = d.file.endsWith(".png") ? "image/png" : d.file.endsWith(".pdf") ? "application/pdf" : "image/jpeg";
    return new Response(new Uint8Array(await readFile(path.join(UPLOAD_DIR, d.file))), { headers: { "content-type": type, "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
  } catch { return new Response("Not found", { status: 404 }); }
}
