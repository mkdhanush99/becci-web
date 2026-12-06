// Chapter events (admin): schedule events, see registrations and attendance, open an event to check members in.
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { canAct } from "@/lib/admin-roles";
import { parseEventState } from "@/lib/meetings";
import { istWhen, phase, type EventPhase } from "@/lib/events";
import { AdminHeader } from "@/design/admin-shell";
import { QueueTabs, TD, TR, Table } from "@/design/admin-list";
import { EmptyState, KpiRow, StatusPill, type Tone } from "@/design/ui";
import { CreateEventForm } from "./EventForms";

export const dynamic = "force-dynamic";
export const metadata = { title: "Chapter events" };

const PH: Record<EventPhase, [string, Tone]> = { upcoming: ["Upcoming", "info"], today: ["Today", "warning"], ended: ["Ended", "neutral"], cancelled: ["Cancelled", "error"] };

export default async function AdminMeetings({ searchParams }: { searchParams: Promise<{ view?: string; chapter?: string }> }) {
  const a = await requireAdmin("operations", "see");
  const sp = await searchParams;
  const view = sp.view === "past" ? "past" : "upcoming";
  const [events, posts, chapters] = await Promise.all([
    db.event.findMany({ orderBy: { date: "desc" }, take: 200 }),
    db.post.findMany({ where: { kind: "EVENT_RSVP" }, select: { title: true, body: true } }),
    db.chapter.findMany({ where: { status: { not: "closed" } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const chapterName = new Map(chapters.map((c) => [c.id, c.name]));
  const st = new Map(posts.map((p) => [p.title, parseEventState(p.body)]));
  const rows = events.map((e) => {
    const s = st.get(`event:${e.id}`);
    const going = s ? Object.values(s.rsvps).filter((v) => v === "GOING").length : 0;
    return { e, ph: phase(e), going, maybe: s ? Object.values(s.rsvps).filter((v) => v === "MAYBE").length : 0, attended: s ? Object.keys(s.attendance).length : 0 };
  });
  const upcoming = rows.filter((r) => r.ph === "upcoming" || r.ph === "today").reverse();
  const past = rows.filter((r) => r.ph === "ended" || r.ph === "cancelled");
  const ended = rows.filter((r) => r.ph === "ended");
  const reg = ended.reduce((n, r) => n + r.going, 0), came = ended.reduce((n, r) => n + r.attended, 0);
  const list = view === "past" ? past : upcoming;
  const nowIst = new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 16);

  return (
    <>
      <AdminHeader title="Chapter events" lead="Schedule chapter meetings and events, follow registrations, and check members in with their personal entry pass or the shared QR code." />
      <KpiRow className="mb-6" items={[
        { label: "Upcoming events", value: upcoming.length },
        { label: "Registered for upcoming", value: upcoming.reduce((n, r) => n + r.going, 0) },
        { label: "Attendance at past events", value: reg ? Math.round((came / reg) * 100) : 0, format: "percent", note: `${came} of ${reg} registered` },
      ]} />
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_400px]">
        <section aria-label="Events" className="min-w-0">
          <div className="mb-4"><QueueTabs items={[
            { label: "Upcoming", href: "/admin/meetings", active: view === "upcoming", count: upcoming.length },
            { label: "Past and cancelled", href: "/admin/meetings?view=past", active: view === "past", count: past.length },
          ]} /></div>
          {list.length ? (
            <Table head={["Event", "When", "Status", "Registered", "Checked in"]} min={720}>
              {list.map(({ e, ph, going, maybe, attended }) => (
                <tr key={e.id} className={TR}>
                  <td className={TD}><Link href={`/admin/meetings/${e.id}`} className="t-label-m text-text-accent hover:underline">{e.title}</Link><p className="t-caption text-text-secondary">{e.chapterId && chapterName.get(e.chapterId) ? `${chapterName.get(e.chapterId)} · ` : ""}{e.location}</p></td>
                  <td className={TD + " whitespace-nowrap"}>{istWhen(e.date)}</td>
                  <td className={TD}><StatusPill tone={PH[ph][1]}>{PH[ph][0]}</StatusPill></td>
                  <td className={TD + " tabular-nums"}>{going}{maybe ? <span className="t-caption text-text-secondary"> · {maybe} maybe</span> : null}</td>
                  <td className={TD + " tabular-nums"}>{ph === "upcoming" ? "—" : attended}</td>
                </tr>
              ))}
            </Table>
          ) : <EmptyState icon="calendar" title={view === "past" ? "No past events" : "No upcoming events"}>{view === "past" ? "Ended and cancelled events appear here." : "Schedule one with the form."}</EmptyState>}
        </section>
        {canAct(a.adminRole, "operations") && <aside><CreateEventForm min={nowIst} chapters={chapters} chapter={/^\d+$/.test(sp.chapter ?? "") ? String(sp.chapter) : ""} /></aside>}
      </div>
    </>
  );
}
