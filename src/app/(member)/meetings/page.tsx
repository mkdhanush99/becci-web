// Meetings, Calendar, RSVP & QR Attendance (/meetings).
import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseEventState } from "@/lib/meetings";
import { listFor, peersFor } from "@/lib/one-to-one";
import { istWhen, phase } from "@/lib/events";
import { MeetingsClient } from "./MeetingsClient";

export const metadata: Metadata = { title: "Meetings & Calendar" };

export default async function MeetingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const me = await requireMember();
  const sp = await searchParams;
  const initialTab = sp.tab === "calendar" ? "calendar" : "one2one";

  const [peers, meetings, events, rsvpPosts] = await Promise.all([
    peersFor(me.id),
    listFor(me.id),
    db.event.findMany({ where: { date: { gt: new Date(Date.now() - 30 * 864e5) } }, orderBy: { date: "asc" }, take: 40 }),
    db.post.findMany({ where: { kind: "EVENT_RSVP" } }),
  ]);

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
