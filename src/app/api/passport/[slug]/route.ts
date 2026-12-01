// GET /api/passport/{slug} — the same server-filtered Passport the /p/{slug} page renders (API-first, mobile-ready).
// Audience comes from the session cookie; protected fields are never present in the response.
import { getPassportView } from "@/lib/passport";

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const r = await getPassportView((await params).slug);
  const status = r.kind === "view" ? 200 : r.kind === "members-only" ? 403 : 404;
  return Response.json(r.kind === "view" ? { kind: r.kind, owner: r.owner, view: r.view } : { kind: r.kind }, { status, headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" } });
}
