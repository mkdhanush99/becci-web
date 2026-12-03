// One chapter event (admin): registration register, check-in by entry pass (a scanned pass opens this page with
// ?pass=), manual check-in, the shared check-in QR, and cancellation. No phone numbers or other contact details.
import Link from "next/link";
import QRCode from "qrcode";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { canAct } from "@/lib/admin-roles";
import { istWhen, loadState, phase, regNo, site } from "@/lib/events";
import { when } from "@/lib/format";
import { AdminHeader } from "@/design/admin-shell";
import { TD, TR, Table } from "@/design/admin-list";
import { Alert, EmptyState, Icon, KpiRow, StatusPill } from "@/design/ui";
import { CancelEvent, PassCheckIn } from "../EventForms";
import { checkInManualAction, enableQrAction } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Event" };

const RSVP: Record<string, [string, "success" | "neutral" | "error"]> = { GOING: ["Registered", "success"], MAYBE: ["Maybe", "neutral"], DECLINED: ["Not going", "error"] };

export default async function AdminEvent({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ pass?: string; done?: string }> }) {
  const a = await requireAdmin("operations", "see");
  const act = canAct(a.adminRole, "operations");
  const id = Number((await params).id);
  const sp = await searchParams;
  const ev = Number.isInteger(id) && id > 0 ? await db.event.findUnique({ where: { id } }) : null;
  if (!ev) return <><AdminHeader title="Event not found" /><Link href="/admin/meetings" className="t-label-m text-text-accent hover:underline">Back to chapter events</Link></>;
  const { post, state } = await loadState(id);
  const ph = phase(ev);
  const ids = [...new Set([...Object.keys(state.rsvps), ...Object.keys(state.attendance)])];
  const people = await db.member.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, memberNo: true } });
  const rows = people.map((m) => ({ ...m, rsvp: state.rsvps[m.id] ?? "", att: state.attendance[m.id] }))
    .sort((x, y) => (x.rsvp === "GOING" ? 0 : 1) - (y.rsvp === "GOING" ? 0 : 1) || x.name.localeCompare(y.name));
  const going = rows.filter((r) => r.rsvp === "GOING").length;
  const checked = rows.filter((r) => r.att).length;
  const shared = post && ph !== "cancelled" ? `${site()}/meetings/checkin?event=${id}&token=${state.qrToken}` : null;
  const sharedSvg = shared ? await QRCode.toString(shared, { type: "svg", margin: 1, width: 160 }) : null;
  const open = ph === "upcoming" || ph === "today";

  return (
    <>
      <Link href="/admin/meetings" className="t-label-m mb-3 flex min-h-11 w-fit items-center gap-1 text-text-secondary hover:text-text-primary"><Icon name="arrow-left" size={18} />Chapter events</Link>
      <AdminHeader title={ev.title} lead={`${istWhen(ev.date)} · ${ev.location}`}
        sub={<div className="mt-2 flex flex-wrap gap-2"><StatusPill tone={ph === "cancelled" ? "error" : ph === "today" ? "warning" : ph === "ended" ? "neutral" : "info"}>{{ upcoming: "Upcoming", today: "Today", ended: "Ended", cancelled: "Cancelled" }[ph]}</StatusPill></div>}
        actions={act && open ? <CancelEvent eventId={id} title={ev.title} told={rows.filter((r) => r.rsvp && r.rsvp !== "DECLINED").length} /> : undefined} />
      {sp.done === "created" && <Alert tone="success" title="Event created" className="mb-6">Members can register from the chapter calendar now.</Alert>}
      {ph === "cancelled" && <Alert tone="error" title="Cancelled" className="mb-6">{ev.cancelReason || "Cancelled by the Secretariat."}{ev.cancelledAt ? ` · ${when(ev.cancelledAt)}` : ""}</Alert>}
      {ev.description && <p className="t-body-m mb-6 max-w-[720px] whitespace-pre-wrap text-text-secondary">{ev.description}</p>}
      <KpiRow className="mb-6" items={[{ label: "Registered", value: going }, { label: "Checked in", value: checked }, { label: "Attendance", value: going ? Math.round((checked / going) * 100) : 0, format: "percent" }]} />
      <p className="sr-only">{going} RSVP Going · {checked} Checked in</p>

      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section aria-labelledby="reg-title" className="min-w-0">
          <h2 id="reg-title" className="t-h3 mb-3 text-text-primary">Register</h2>
          {rows.length ? (
            <Table head={["Member", "Reference", "Response", "Check-in", ""]} min={640}>
              {rows.map((r) => (
                <tr key={r.id} className={TR}>
                  <td className={TD}><Link href={`/admin/members/${r.id}`} className="t-label-m text-text-accent hover:underline">{r.name}</Link></td>
                  <td className={TD + " font-mono text-[14px] tabular-nums"}>{r.rsvp === "GOING" ? regNo(id, r.id) : "—"}</td>
                  <td className={TD}>{r.rsvp ? <StatusPill tone={RSVP[r.rsvp][1]}>{RSVP[r.rsvp][0]}</StatusPill> : "—"}</td>
                  <td className={TD}>{r.att ? <span className="t-body-s">{when(new Date(r.att.at))} <span className="text-text-secondary">· {r.att.method === "admin" ? "by organiser" : "QR"}</span></span> : "—"}</td>
                  <td className={TD + " text-right"}>{act && ph !== "cancelled" && ph !== "upcoming" && r.rsvp === "GOING" && !r.att && (
                    <form action={checkInManualAction.bind(null, id, r.id)}><button className="t-label-m min-h-10 rounded-ds-md border border-border-strong bg-bg-surface px-3 hover:bg-bg-muted" aria-label={`Check in ${r.name}`}>Check in</button></form>
                  )}</td>
                </tr>
              ))}
            </Table>
          ) : <EmptyState icon="users" title="No responses yet">Members register from the chapter calendar.</EmptyState>}
        </section>
        <aside className="flex flex-col gap-6">
          {act && <PassCheckIn eventId={id} initial={sp.pass ?? ""} disabled={ph === "cancelled" ? "Check-in is closed: the event was cancelled." : ph === "upcoming" ? "Check-in opens on the day of the event." : undefined} />}
          <div className="flex flex-col gap-3 rounded-ds-lg border border-border-default bg-bg-surface p-5">
            <h2 className="t-h3 text-text-primary">Shared check-in QR</h2>
            {sharedSvg ? <>
              <p className="t-body-s text-text-secondary">Display this at the venue. Signed-in members scan it to check themselves in.</p>
              <div className="w-40 rounded-ds-md border border-border-default bg-white p-2" role="img" aria-label="Shared check-in QR code" dangerouslySetInnerHTML={{ __html: sharedSvg }} />
              <p className="t-caption break-all text-text-secondary">Check-in URL: {shared}</p>
            </> : ph === "cancelled" ? <p className="t-body-s text-text-secondary">Not available for a cancelled event.</p>
              : act ? <form action={enableQrAction.bind(null, id)}><button className="t-label-m min-h-11 rounded-ds-md border border-border-strong bg-bg-surface px-4 hover:bg-bg-muted">Enable QR check-in</button></form> : <p className="t-body-s text-text-secondary">Not enabled.</p>}
          </div>
        </aside>
      </div>
    </>
  );
}
