import { readFile } from "node:fs/promises";
import path from "node:path";
import { getMember } from "@/lib/auth";
import { UPLOAD_DIR } from "@/lib/upload";

// Certificates: verification staff only.
export async function GET(req: Request) {
  const m = await getMember();
  if (!m || m.role !== "admin") return new Response("Forbidden", { status: 403 });
  const f = new URL(req.url).searchParams.get("f") || "";
  if (!/^[a-f0-9]{32}\.(pdf|jpg|png)$/.test(f)) return new Response("Bad request", { status: 400 });
  const type = { pdf: "application/pdf", jpg: "image/jpeg", png: "image/png" }[f.split(".")[1]]!;
  try {
    return new Response(await readFile(path.join(UPLOAD_DIR, f)), { headers: { "content-type": type, "cache-control": "private, no-store" } });
  } catch { return new Response("Not found", { status: 404 }); }
}
