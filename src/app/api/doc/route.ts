import { readFile } from "node:fs/promises";
import path from "node:path";
import { audit, getAdmin } from "@/lib/auth";
import { canSee } from "@/lib/admin-roles";
import { scopeError } from "@/lib/jurisdiction-server";
import { db } from "@/lib/db";
import { UPLOAD_DIR } from "@/lib/upload";

// Certificates: verification staff only.
export async function GET(req: Request) {
  // An active admin with the second factor done and Membership operations access, for a member in their jurisdiction.
  const a = await getAdmin();
  if (!a || !canSee(a.adminRole, "operations")) return new Response("Forbidden", { status: 403 });
  const f = new URL(req.url).searchParams.get("f") || "";
  if (!/^[a-f0-9]{32}\.(pdf|jpg|png)$/.test(f)) return new Response("Bad request", { status: 400 });
  const doc = await db.document.findFirst({ where: { file: f }, select: { id: true, memberId: true } });
  if (!doc || (await scopeError(a, doc.memberId))) return new Response("Not found", { status: 404 });
  await audit(a.id, "document:view", doc.id);
  const type = { pdf: "application/pdf", jpg: "image/jpeg", png: "image/png" }[f.split(".")[1]]!;
  try {
    return new Response(await readFile(path.join(UPLOAD_DIR, f)), { headers: { "content-type": type, "cache-control": "private, no-store" } });
  } catch { return new Response("Not found", { status: 404 }); }
}
