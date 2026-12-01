import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import QRCode from "qrcode";
import { db } from "@/lib/db";
import { audit, requireAdmin } from "@/lib/auth";
import { parseEventState } from "@/lib/meetings";

const site = () => (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");

async function createMeeting(fd: FormData) {
  "use server";
  const admin = await requireAdmin();
  const title = String(fd.get("title") || "").trim().slice(0, 140);
  const dateStr = String(fd.get("date") || "");
  const location = String(fd.get("location") || "").trim().slice(0, 140);
  const description = String(fd.get("description") || "").trim().slice(0, 800);
  if (!title || !dateStr || !location) return;

  const ev = await db.event.create({
    data: { title, date: new Date(dateStr), location, description, membersOnly: true },
  });
  const token = randomBytes(8).toString("hex");
  await db.post.create({
    data: { kind: "EVENT_RSVP", title: `event:${ev.id}`, body: JSON.stringify({ rsvps: {}, attendance: {}, qrToken: token }), link: String(ev.id) },
  });
  await audit(admin.id, "meeting.create", `event ${ev.id}: ${title}`);
  revalidatePath("/admin/meetings");
  revalidatePath("/meetings");
}

async function ensureQrSession(eventId: number) {
  "use server";
  const admin = await requireAdmin();
  const key = `event:${eventId}`;
  const existing = await db.post.findFirst({ where: { kind: "EVENT_RSVP", title: key } });
  const token = randomBytes(8).toString("hex");
  if (!existing) {
    await db.post.create({
      data: { kind: "EVENT_RSVP", title: key, body: JSON.stringify({ rsvps: {}, attendance: {}, qrToken: token }), link: String(eventId) },
    });
    await audit(admin.id, "meeting.qr_enable", key);
  }
  revalidatePath("/admin/meetings");
  revalidatePath("/meetings");
}

export default async function AdminMeetings() {
  const [events, rsvpPosts] = await Promise.all([
    db.event.findMany({ orderBy: { date: "desc" }, take: 30 }),
    db.post.findMany({ where: { kind: "EVENT_RSVP" } }),
  ]);
  const stateMap = new Map(rsvpPosts.map((p) => [p.title, parseEventState(p.body)]));

  const cards = await Promise.all(events.map(async (e) => {
    const st = stateMap.get(`event:${e.id}`);
    const checkinUrl = st?.qrToken ? `${site()}/meetings/checkin?event=${e.id}&token=${st.qrToken}` : null;
    const qrSvg = checkinUrl ? await QRCode.toString(checkinUrl, { type: "svg", width: 120, margin: 1 }) : null;
    const going = st ? Object.values(st.rsvps).filter((v) => v === "GOING").length : 0;
    const attended = st ? Object.values(st.attendance) : [];
    return { e, checkinUrl, qrSvg, going, attended };
  }));

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl">Chapter meetings, RSVP &amp; QR attendance</h1>
        <p className="mt-1 text-sm text-slate">Create meetings, view RSVPs, and display QR check-in codes for member attendance.</p>
      </div>

      <form action={createMeeting} className="card grid gap-3 sm:grid-cols-2">
        <h2 className="text-lg font-semibold sm:col-span-2">Schedule chapter meeting</h2>
        <input name="title" required placeholder="Meeting title" className="field" />
        <input name="date" type="datetime-local" required className="field" />
        <input name="location" required placeholder="Venue or online link" className="field" />
        <input name="description" placeholder="Agenda / notes" className="field" />
        <div className="sm:col-span-2"><button className="btn">Create meeting &amp; QR</button></div>
      </form>

      <div className="space-y-4">
        {cards.map(({ e, checkinUrl, qrSvg, going, attended }) => (
          <div key={e.id} className="card flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-xs text-slate">{e.date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })} · {e.location}</p>
              <h3 className="text-lg font-semibold">{e.title}</h3>
              <p className="text-sm text-slate">{e.description}</p>
              <p className="pt-1 text-sm font-semibold text-navy">{going} RSVP Going · {attended.length} Checked in</p>
              {attended.length > 0 && (
                <p className="text-xs text-slate">Checked in: {attended.map((a) => a.name).join(", ")}</p>
              )}
              {checkinUrl && <p className="break-all text-xs text-slate">Check-in URL: {checkinUrl}</p>}
            </div>
            {qrSvg ? (
              <div className="shrink-0 rounded-lg border border-mist bg-white p-2" dangerouslySetInnerHTML={{ __html: qrSvg }} />
            ) : (
              <form action={ensureQrSession.bind(null, e.id)}>
                <button className="btn-ghost text-sm">Enable QR check-in</button>
              </form>
            )}
          </div>
        ))}
        {!cards.length && <p className="text-sm text-slate">No meetings scheduled yet.</p>}
      </div>
    </div>
  );
}
