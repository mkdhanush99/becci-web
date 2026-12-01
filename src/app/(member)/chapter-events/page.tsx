import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseEventMeta, parseEventReg } from "@/lib/events";
import { EventsClient, type EventItem } from "./EventsClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Chapter & Member Events" };

export default async function ChapterEventsPage() {
  const me = await requireMember();

  const [events, metaPosts, regPosts] = await Promise.all([
    db.event.findMany({ orderBy: { date: "asc" }, take: 50 }),
    db.post.findMany({ where: { kind: "EVENT_META" } }),
    db.post.findMany({ where: { kind: "EVENT_REG" } }),
  ]);

  const metaByEvent = new Map<number, ReturnType<typeof parseEventMeta>>();
  for (const p of metaPosts) {
    const id = Number(p.link);
    if (Number.isInteger(id)) metaByEvent.set(id, parseEventMeta(p.body));
  }

  const regsByEvent = new Map<number, ReturnType<typeof parseEventReg>[]>();
  for (const p of regPosts) {
    const r = parseEventReg(p.body);
    if (!r) continue;
    const arr = regsByEvent.get(r.eventId) ?? [];
    arr.push(r);
    regsByEvent.set(r.eventId, arr);
  }

  const items: EventItem[] = events.map((ev) => {
    const meta = metaByEvent.get(ev.id) ?? { capacity: 0, cancelled: false };
    const regs = (regsByEvent.get(ev.id) ?? []).filter((x): x is NonNullable<typeof x> => Boolean(x));
    const activeCount = regs.filter((r) => r.status !== "CANCELLED").length;
    const myReg = regs.find((r) => r.memberId === me.id && r.attendeeType === "MEMBER") ?? null;
    const myVisitors = regs.filter((r) => r.memberId === me.id && r.attendeeType === "VISITOR").map((v) => v.attendeeName);
    return {
      id: ev.id,
      title: ev.title,
      date: ev.date.toISOString(),
      location: ev.location,
      description: ev.description,
      capacity: meta.capacity,
      cancelled: meta.cancelled,
      registeredCount: activeCount,
      myStatus: myReg ? myReg.status : null,
      myVisitors,
    };
  });

  return <EventsClient items={items} />;
}
