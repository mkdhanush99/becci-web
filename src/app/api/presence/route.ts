// Portal heartbeat (every ~30s while a member page is in front): online status, delivered ticks, unread badge.
import { getMember } from "@/lib/auth";
import { touch, unreadTotal } from "@/lib/dm";
import { sameOrigin } from "@/lib/same-origin";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return Response.json({ error: "Forbidden" }, { status: 403 });
  const me = await getMember();
  if (!me) return Response.json({ error: "Sign in required" }, { status: 401 });
  await touch(me.id);
  return Response.json({ unread: await unreadTotal(me.id) }, { headers: { "Cache-Control": "no-store" } });
}
