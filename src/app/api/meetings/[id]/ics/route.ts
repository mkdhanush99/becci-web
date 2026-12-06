// Calendar file (.ics) for an accepted 1:1 meeting. Only its two members can download it.
import { getMember } from "@/lib/auth";
import { icsFor } from "@/lib/one-to-one";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getMember();
  if (!me) return new Response("Sign in to download this calendar file.", { status: 401 });
  const { id } = await params;
  const ics = await icsFor(me.id, id);
  if (!ics) return new Response("Not found", { status: 404 });
  return new Response(ics, { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="becci-meeting.ics"`, "Cache-Control": "private, no-store" } });
}
