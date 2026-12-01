import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseEventMeta, parseEventReg } from "@/lib/events";
import { createEvent, markRegAttended, toggleEventCancelled } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Events Management · Admin" };

export default async function AdminEventsPage() {
  await requireAdmin();

  const [events, metaPosts, regPosts] = await Promise.all([
    db.event.findMany({ orderBy: { date: "desc" }, take: 40 }),
    db.post.findMany({ where: { kind: "EVENT_META" } }),
    db.post.findMany({ where: { kind: "EVENT_REG" }, orderBy: { createdAt: "desc" } }),
  ]);

  const metaMap = new Map<number, ReturnType<typeof parseEventMeta>>();
  for (const p of metaPosts) {
    const id = Number(p.link);
    if (Number.isInteger(id)) metaMap.set(id, parseEventMeta(p.body));
  }

  const regsByEvent = new Map<number, { postId: number; reg: NonNullable<ReturnType<typeof parseEventReg>> }[]>();
  for (const p of regPosts) {
    const r = parseEventReg(p.body);
    if (!r) continue;
    const arr = regsByEvent.get(r.eventId) ?? [];
    arr.push({ postId: p.id, reg: r });
    regsByEvent.set(r.eventId, arr);
  }

  const totalRegs = regPosts.map((p) => parseEventReg(p.body)).filter((r) => r && r.status !== "CANCELLED").length;
  const totalAttended = regPosts.map((p) => parseEventReg(p.body)).filter((r) => r && r.status === "ATTENDED").length;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-navy">Events Management</h1>
        <p className="mt-1 text-sm text-slate">Create BECCI events, set capacity, mark attendance, and manage cancellations.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card">
          <p className="text-xs uppercase text-slate">Total Events</p>
          <p className="mt-1 text-2xl font-bold text-navy">{events.length}</p>
        </div>
        <div className="card">
          <p className="text-xs uppercase text-slate">Active Registrations</p>
          <p className="mt-1 text-2xl font-bold text-navy">{totalRegs}</p>
        </div>
        <div className="card">
          <p className="text-xs uppercase text-slate">Attended</p>
          <p className="mt-1 text-2xl font-bold text-navy">{totalAttended}</p>
        </div>
      </div>

      <form action={createEvent} className="card space-y-3">
        <h2 className="text-lg font-semibold text-navy">Create Event</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <input name="title" placeholder="Event title" required className="field" />
          <input name="date" type="datetime-local" required className="field" />
          <input name="location" placeholder="Venue / city" required className="field" />
          <input name="capacity" type="number" min="0" placeholder="Capacity (0 = unlimited)" defaultValue="50" className="field" />
        </div>
        <textarea name="description" rows={2} placeholder="Event description..." className="field" />
        <button className="btn">Create event</button>
      </form>

      <div className="space-y-4">
        {events.map((ev) => {
          const meta = metaMap.get(ev.id) ?? { capacity: 0, cancelled: false };
          const regs = regsByEvent.get(ev.id) ?? [];
          const activeRegs = regs.filter((x) => x.reg.status !== "CANCELLED");
          const attendedCount = regs.filter((x) => x.reg.status === "ATTENDED").length;
          return (
            <div key={ev.id} data-event-title={ev.title} className="card space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-navy">{ev.title}</span>
                    {meta.cancelled && <span className="pill bg-red-50 text-red-800">Cancelled</span>}
                  </div>
                  <p className="text-xs text-slate">
                    {new Date(ev.date).toLocaleString("en-IN")} · {ev.location} · Registered: {activeRegs.length}
                    {meta.capacity > 0 ? `/${meta.capacity}` : ""} · Attended: {attendedCount}
                  </p>
                </div>
                <form action={toggleEventCancelled}>
                  <input type="hidden" name="eventId" value={ev.id} />
                  <input type="hidden" name="cancelled" value={meta.cancelled ? "0" : "1"} />
                  <button className="btn-ghost text-sm">{meta.cancelled ? "Reopen event" : "Cancel event"}</button>
                </form>
              </div>
              {activeRegs.length > 0 && (
                <div className="divide-y divide-mist border-t border-mist pt-2 text-sm">
                  {activeRegs.map(({ postId, reg }) => (
                    <div key={postId} className="flex items-center justify-between py-1.5">
                      <span>
                        {reg.attendeeName}{" "}
                        <span className="text-xs text-slate">({reg.attendeeType} · {reg.status})</span>
                      </span>
                      {reg.status !== "ATTENDED" && (
                        <form action={markRegAttended}>
                          <input type="hidden" name="postId" value={postId} />
                          <button className="btn text-xs">Mark attended</button>
                        </form>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
