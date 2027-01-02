// Portal heartbeat (every ~30s while a member page is in front): online status, delivered ticks, unread badge.
import { getMember } from "@/lib/auth";
import { touch, unreadTotal } from "@/lib/dm";
import { sameOrigin } from "@/lib/same-origin";
import { db } from "@/lib/db";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return Response.json({ error: "Forbidden" }, { status: 403 });
  const me = await getMember();
  if (!me) return Response.json({ error: "Sign in required" }, { status: 401 });
  await touch(me.id);
  // unread: messages (Activity tab badge); notes: unread notifications (Updates tab badge).
  const [unread, notes] = await Promise.all([unreadTotal(me.id), db.notification.count({ where: { memberId: me.id, readAt: null } }).catch(() => 0)]);
  return Response.json({ unread, notes }, { headers: { "Cache-Control": "no-store" } });
}
