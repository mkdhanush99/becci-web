// Scheme engagement events from the member portal. Signed-in members only; validated, rate limited and
// de-duplicated in lib/scheme-tracking. Returns no analytics data.
import { getMember } from "@/lib/auth";
import { isClientEvent, recordSchemeEvent, schemeIdOf } from "@/lib/scheme-tracking";
import { crossSite } from "@/lib/same-origin";

export async function POST(req: Request) {
  if (crossSite(req)) return Response.json({ error: "Forbidden" }, { status: 403 });
  const me = await getMember();
  if (!me) return Response.json({ error: "Sign in first." }, { status: 401 });
  if ((req.headers.get("content-length") ? Number(req.headers.get("content-length")) : 0) > 16_000) return Response.json({ error: "Too large." }, { status: 413 });
  let body: unknown;
  try { body = JSON.parse(await req.text()); } catch { return Response.json({ error: "Invalid JSON." }, { status: 400 }); }
  const list = Array.isArray((body as { events?: unknown })?.events) ? (body as { events: unknown[] }).events.slice(0, 50) : [];
  if (!list.length) return Response.json({ error: "No events." }, { status: 400 });
  const ua = req.headers.get("user-agent");
  let stored = 0, rejected = 0;
  for (const raw of list) {
    const e = (raw ?? {}) as Record<string, unknown>;
    const schemeId = schemeIdOf(e.schemeId);
    if (!schemeId || !isClientEvent(e.type)) { rejected++; continue; }
    const r = await recordSchemeEvent({ memberId: me.id, schemeId, type: e.type, eventId: typeof e.eventId === "string" ? e.eventId : undefined, source: typeof e.source === "string" ? e.source : undefined, ua });
    if (!r.ok) {
      if (r.status === 429) return Response.json({ error: r.error, stored }, { status: 429 });
      rejected++;
    } else if (r.stored) stored++;
  }
  return Response.json({ ok: true, stored, rejected });
}
