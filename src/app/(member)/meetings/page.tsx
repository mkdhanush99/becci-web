// Meetings, Calendar, RSVP & QR Attendance (/meetings).
import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseEventState } from "@/lib/meetings";
import { listFor, peersFor } from "@/lib/one-to-one";
import { istWhen, phase } from "@/lib/events";
import { myChapters } from "@/lib/chapters";
import { MeetingsClient } from "./MeetingsClient";

export const metadata: Metadata = { title: "Meetings & Calendar" };

export default async function MeetingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const me = await requireMember();
  const sp = await searchParams;
  const initialTab = sp.tab === "calendar" ? "calendar" : "one2one";

  const [peers, meetings, events, rsvpPosts, chapters, mineCh] = await Promise.all([
    peersFor(me.id),
    listFor(me.id),
    db.event.findMany({ where: { date: { gt: new Date(Date.now() - 30 * 864e5) } }, orderBy: { date: "asc" }, take: 40 }),
    db.post.findMany({ where: { kind: "EVENT_RSVP" } }),
    db.chapter.findMany({ select: { id: true, name: true, slug: true } }),
    myChapters(me.id),
  ]);
  const CH = new Map(chapters.map((c) => [c.id, c])), MINE = new Set(mineCh.map((c) => c.id));

  const stateByEvent = new Map(rsvpPosts.map((p) => [p.title, parseEventState(p.body)]));
  const calendar = events.map((e) => {
    const st = stateByEvent.get(`event:${e.id}`);
    return {
      id: e.id,
      title: e.title,
      date: e.date.toISOString(),
      when: istWhen(e.date),
      location: e.location,
      description: e.description,
      phase: phase(e),
      cancelReason: e.cancelReason,
      myRsvp: st?.rsvps[me.id] ?? null,
      checkedInAt: st?.attendance[me.id]?.at ?? null,
      goingCount: st ? Object.values(st.rsvps).filter((v) => v === "GOING").length : 0,
      chapter: e.chapterId && CH.get(e.chapterId) ? { name: CH.get(e.chapterId)!.name, slug: CH.get(e.chapterId)!.slug, mine: MINE.has(e.chapterId) } : null,
    };
  });

  return (
    <MeetingsClient
      initialTab={initialTab}
      peers={peers}
      meetings={meetings}
      calendar={calendar}
    />
  );
}
