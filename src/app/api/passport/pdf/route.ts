// S6 PDF for the signed-in owner. GET ?view=public|member[&inline=1] renders the PDF (not recorded).
// POST records a new snapshot (version, page count, audit) — "Generate PDF".
import { getMember } from "@/lib/auth";
import { ownerPassportPdf } from "@/lib/passport";
import { crossSite } from "@/lib/same-origin";

export async function GET(req: Request) {
  if (!(await getMember())) return new Response("Sign in required", { status: 401 });
  const q = new URL(req.url).searchParams;
  const r = await ownerPassportPdf(q.get("view") === "member" ? "member" : "public", false);
  return new Response(new Uint8Array(r.bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${q.get("inline") === "1" ? "inline" : "attachment"}; filename="${r.filename}"`,
      "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex", "X-Pdf-Pages": String(r.pages), "X-Pdf-Version": String(r.version),
    },
  });
}

// POST = "Generate PDF": records the snapshot and returns its metadata (the browser then downloads with GET).
export async function POST(req: Request) {
  if (crossSite(req)) return Response.json({ error: "Forbidden" }, { status: 403 });
  const o = req.headers.get("origin");
  if (o && o !== new URL(req.url).origin) return Response.json({ error: "Forbidden" }, { status: 403 });
  if (!(await getMember())) return Response.json({ error: "Sign in required" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const r = await ownerPassportPdf(body?.view === "member" ? "member" : "public", true);
  return Response.json({ ok: true, pages: r.pages, version: r.version }, { headers: { "Cache-Control": "private, no-store" } });
}
