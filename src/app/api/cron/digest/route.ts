// Weekly digest. No always-on worker: call this from a Hostinger cron job once a week with
//   curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://member.becci.in/api/cron/digest
// Sends one email per opted-in member summarising unread in-app notifications from the last 7 days.
import { db } from "@/lib/db";
import { sendNow } from "@/lib/email";

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("forbidden", { status: 403 });
  const since = new Date(Date.now() - 7 * 864e5), week = new Date().toISOString().slice(0, 10);
  const unread = await db.notification.groupBy({ by: ["memberId"], where: { readAt: null, createdAt: { gt: since } }, _count: true });
  let sent = 0;
  for (const u of unread) {
    const m = await db.member.findUnique({ where: { id: u.memberId }, select: { id: true, name: true, email: true, data: true, role: true } });
    if (!m || m.role === "admin" || JSON.parse(m.data || "{}").bdp?.emailPrefs?.categories?.digest !== true) continue;
    const items = (await db.notification.findMany({ where: { memberId: m.id, readAt: null, createdAt: { gt: since } }, orderBy: { createdAt: "desc" }, take: 8, select: { title: true } })).map((n) => n.title);
    const r = await sendNow("digest", { email: m.email, name: m.name, memberId: m.id }, { name: m.name, items: u._count > items.length ? [...items, `…and ${u._count - items.length} more`] : items }, { idem: `digest:${m.id}:${week}` });
    if (r.status === "sent") sent++;
  }
  return Response.json({ members: unread.length, sent });
}
