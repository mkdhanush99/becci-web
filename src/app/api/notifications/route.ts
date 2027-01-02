// Header bell: the signed-in member's own latest notifications and unread count (GET), and "mark all read" (POST).
// Reads only the member's own rows; titles, bodies and links are the same ones the Notifications page shows.
import { getMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { sameOrigin } from "@/lib/same-origin";

const noStore = { "Cache-Control": "no-store" };

export async function GET() {
  const me = await getMember();
  if (!me) return Response.json({ error: "Sign in required" }, { status: 401 });
  const [unread, items] = await Promise.all([
    db.notification.count({ where: { memberId: me.id, readAt: null } }),
    db.notification.findMany({ where: { memberId: me.id }, orderBy: { createdAt: "desc" }, take: 8, select: { id: true, title: true, body: true, link: true, readAt: true, createdAt: true } }),
  ]);
  // Only in-portal links are returned, so the menu never sends a member off-site.
  return Response.json({
    unread,
    items: items.map((n) => ({ id: n.id, title: n.title, body: n.body, link: n.link.startsWith("/") && !n.link.startsWith("//") ? n.link : "", unread: !n.readAt, at: n.createdAt.toISOString() })),
  }, { headers: noStore });
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return Response.json({ error: "Forbidden" }, { status: 403 });
  const me = await getMember();
  if (!me) return Response.json({ error: "Sign in required" }, { status: 401 });
  await db.notification.updateMany({ where: { memberId: me.id, readAt: null }, data: { readAt: new Date() } });
  return Response.json({ unread: 0 }, { headers: noStore });
}
