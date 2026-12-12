// Serves a stored copy of a scheme asset (official logo, banner or guideline PDF) imported from the BECCI Engine.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { ASSET_DIR } from "@/lib/engine/sync";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-f0-9]{8,64}$/i.test(id)) return new Response("Not found", { status: 404 });
  const a = await db.engineAsset.findUnique({ where: { id } });
  if (!a?.file || !/^[a-f0-9]{64}\.(png|jpg|webp|svg|gif|pdf)$/.test(a.file)) return new Response("Not found", { status: 404 });
  const buf = await readFile(path.join(ASSET_DIR, a.file)).catch(() => null);
  if (!buf) return new Response("Not found", { status: 404 });
  const headers: Record<string, string> = { "content-type": a.mime || "application/octet-stream", "cache-control": "public, max-age=86400, immutable", "x-content-type-options": "nosniff" };
  if (a.mime === "image/svg+xml") headers["content-security-policy"] = "default-src 'none'; style-src 'unsafe-inline'; sandbox";
  if (a.mime === "application/pdf") headers["content-disposition"] = `inline; filename="${(a.title || "document").replace(/[^\w .-]+/g, "").slice(0, 80) || "document"}.pdf"`;
  return new Response(new Uint8Array(buf), { headers });
}
