"use client";
import { day } from "@/lib/format";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, ButtonLink, Card, cx, EmptyState, PageHeader, SelectField, StatusPill, TextField, inputClass } from "@/design/ui";
import { Dialog, Tabs, Toast } from "@/design/interactive";
import type { OneToOneData, OneToOneStatus, RsvpChoice } from "@/lib/meetings";
import { requestOneToOne, setEventRsvp, updateOneToOne } from "./actions";

type MeetingRow = OneToOneData & { id: number; title: string; createdAt: string };
type CalendarRow = { id: number; title: string; date: string; when: string; location: string; description: string; phase: "upcoming" | "today" | "ended" | "cancelled"; cancelReason: string; myRsvp: RsvpChoice | null; checkedInAt: string | null; goingCount: number };

const STATUS_TONE: Record<OneToOneStatus, "info" | "success" | "neutral" | "error"> = {
  REQUESTED: "info",
  CONFIRMED: "success",
  COMPLETED: "neutral",
  CANCELLED: "error",
};

export function MeetingsClient({
  meId, initialTab, peers, meetings, calendar,
}: {
  meId: string; initialTab: "one2one" | "calendar"; peers: { id: string; label?: string; name?: string }[];
  meetings: MeetingRow[]; calendar: CalendarRow[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"one2one" | "calendar">(initialTab);
  const [open, setOpen] = useState(false);
  const [toId, setToId] = useState("");
  const [title, setTitle] = useState("");
  const [dateTime, setDateTime] = useState("");
  const [mode, setMode] = useState<"in_person" | "online">("in_person");
  const [location, setLocation] = useState("");
  const [agenda, setAgenda] = useState("");
  const [err, setErr] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [cancelFor, setCancelFor] = useState<CalendarRow | null>(null);
  const [pending, start] = useTransition();

  const submit1to1 = () => start(async () => {
    setErr("");
    const r = await requestOneToOne({ toId, title, dateTime, mode, location, agenda });
    if ("error" in r && r.error) { setErr(r.error); return; }
    setOpen(false); setToId(""); setTitle(""); setDateTime(""); setLocation(""); setAgenda("");
    setToast("1:1 meeting request sent");
    router.refresh();
  });

  const change1to1 = (id: number, status: OneToOneStatus, msg: string) => start(async () => {
    setErr("");
    const r = await updateOneToOne(id, status);
    if ("error" in r && r.error) { setErr(r.error); return; }
    setToast(msg);
    router.refresh();
  });

  const rsvp = (eventId: number, choice: RsvpChoice) => start(async () => {
    const r = await setEventRsvp(eventId, choice);
    if ("error" in r && r.error) { setToast(r.error); return; }
    setToast(choice === "GOING" ? "Registered. Your entry pass is ready." : choice === "MAYBE" ? "Saved as maybe" : "Registration cancelled");
    router.refresh();
  });

  return (
    <main className="flex w-full min-w-0 max-w-[1160px] flex-col gap-6 px-4 pb-16 pt-6 lg:px-12 lg:pt-8">
      <PageHeader
        title="1:1 Meetings & Chapter Calendar"
        lead="Schedule one-to-one business meetings, register for chapter events and show your entry pass at the door."
        actions={<Button type="button" iconLeft="plus" onClick={() => { setOpen(true); setErr(""); }} disabled={peers.length === 0}>Request 1:1 meeting</Button>}
      />

      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "one2one", label: `1:1 Meetings (${meetings.length})` },
            { value: "calendar", label: `Chapter Calendar (${calendar.length})` },
          ]}
        />
      </div>

      {err && <Alert tone="error" title="Could not update meeting">{err}</Alert>}

      {tab === "one2one" && (
        meetings.length === 0 ? (
          <Card>
            <EmptyState icon="calendar" title="No 1:1 meetings yet"
              action={<Button type="button" onClick={() => setOpen(true)} disabled={peers.length === 0}>Request your first 1:1</Button>}>
              Meet fellow BECCI members to exchange referrals and explore collaborations.
            </EmptyState>
          </Card>
        ) : (
          <ul className="divide-y divide-border-subtle overflow-hidden rounded-ds-lg border border-border-default bg-bg-surface">
            {meetings.map((m) => {
              const incoming = m.toId === meId;
              const peerName = incoming ? m.fromName : m.toName;
              return (
                <li key={m.id} className="flex flex-col gap-3 px-5 py-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusPill tone={STATUS_TONE[m.status]}>{m.status.charAt(0) + m.status.slice(1).toLowerCase()}</StatusPill>
                    <StatusPill tone="neutral">{m.mode === "online" ? "Online" : "In person"}</StatusPill>
                  </div>
                  <div>
                    <h2 className="t-h4 text-text-primary">{m.title}</h2>
                    <p className="t-caption text-text-secondary">With {peerName} · {m.dateTime ? m.dateTime.replace("T", ", ") : "Time to be agreed"}</p>
                    <p className="t-caption text-text-tertiary">{m.location}</p>
                  </div>
                  {m.agenda && <p className="t-body-s text-text-secondary">{m.agenda}</p>}
                  <div className="flex flex-wrap gap-2">
                    {incoming && m.status === "REQUESTED" && (
                      <Button type="button" disabled={pending} onClick={() => change1to1(m.id, "CONFIRMED", "Meeting confirmed")}>Confirm</Button>
                    )}
                    {m.status === "CONFIRMED" && (
                      <Button type="button" variant="secondary" disabled={pending} onClick={() => change1to1(m.id, "COMPLETED", "Marked completed")}>Mark completed</Button>
                    )}
                    {["REQUESTED", "CONFIRMED"].includes(m.status) && (
                      <Button type="button" variant="ghost" disabled={pending} onClick={() => change1to1(m.id, "CANCELLED", "Meeting cancelled")}>Cancel</Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )
      )}

      {tab === "calendar" && (
        calendar.length === 0 ? (
          <Card><EmptyState icon="calendar" title="No upcoming chapter meetings">Scheduled BECCI chapter meetings and events will appear here.</EmptyState></Card>
        ) : (
          <ul className="divide-y divide-border-subtle overflow-hidden rounded-ds-lg border border-border-default bg-bg-surface">
            {calendar.map((e) => {
              const open = e.phase === "upcoming" || e.phase === "today";
              return (
                <li key={e.id} className={cx("flex flex-col gap-3 px-5 py-4", !open && "bg-bg-subtle")}>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusPill tone={e.phase === "cancelled" ? "error" : e.phase === "today" ? "warning" : e.phase === "ended" ? "neutral" : "info"}>
                      {e.phase === "cancelled" ? "Cancelled" : e.phase === "today" ? "Today" : e.phase === "ended" ? "Ended" : day(e.date)}
                    </StatusPill>
                    {e.myRsvp === "GOING" && open && <StatusPill tone="success">Registered</StatusPill>}
                    {e.myRsvp === "MAYBE" && open && <StatusPill tone="neutral">Maybe</StatusPill>}
                    {e.checkedInAt && <StatusPill tone="success">Checked in</StatusPill>}
                    <span className="t-caption ml-auto text-text-secondary">{e.goingCount} going</span>
                  </div>
                  <div>
                    <h2 className={cx("t-h4 text-text-primary", e.phase === "cancelled" && "line-through decoration-1")}>{e.title}</h2>
                    <p className="t-caption text-text-secondary">{e.when} · {e.location}</p>
                  </div>
                  {e.description && <p className="t-body-s text-text-secondary">{e.description}</p>}
                  {e.phase === "cancelled" && <p className="t-body-s text-status-error">Cancelled by the Secretariat{e.cancelReason ? `: ${e.cancelReason}` : "."}</p>}
                  {open && (
                    <div className="flex flex-wrap items-center gap-2">
                      {e.myRsvp === "GOING" ? (
                        <>
                          <ButtonLink href={`/meetings/pass/${e.id}`} iconLeft="qr-code" className="!min-h-10 !px-4">Entry pass</ButtonLink>
                          {!e.checkedInAt && <Button type="button" variant="secondary" className="!min-h-10 !px-3" disabled={pending} onClick={() => setCancelFor(e)}>Cancel registration</Button>}
                        </>
                      ) : (
                        <>
                          <Button type="button" className="!min-h-10 !px-4" disabled={pending} onClick={() => rsvp(e.id, "GOING")}>Register</Button>
                          {e.myRsvp !== "MAYBE" && <Button type="button" variant="secondary" className="!min-h-10 !px-3" disabled={pending} onClick={() => rsvp(e.id, "MAYBE")}>Maybe</Button>}
                          {e.myRsvp !== "DECLINED" && <Button type="button" variant="secondary" className="!min-h-10 !px-3" disabled={pending} onClick={() => rsvp(e.id, "DECLINED")}>Not going</Button>}
                        </>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )
      )}

      <Dialog open={!!cancelFor} onClose={() => setCancelFor(null)} title="Cancel your registration?"
        actions={<>
          <Button type="button" variant="secondary" onClick={() => setCancelFor(null)}>Keep registration</Button>
          <Button type="button" disabled={pending} onClick={() => { const id = cancelFor!.id; setCancelFor(null); rsvp(id, "DECLINED"); }}>Cancel registration</Button>
        </>}>
        <p className="t-body-m text-text-secondary">Your entry pass for {cancelFor?.title} will stop working. You can register again before the event.</p>
      </Dialog>

      <Dialog open={open} onClose={() => setOpen(false)} title="Request a 1:1 business meeting"
        actions={<>
          <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
          <Button type="button" disabled={pending} onClick={submit1to1}>{pending ? "Sending…" : "Send request"}</Button>
        </>}>
        <div className="flex flex-col gap-3">
          <SelectField id="m-peer" label="Meet with" placeholder="Select member"
            options={peers.map((p) => ({ value: p.id, label: p.name ?? p.label ?? "" }))}
            value={toId} onChange={(e) => setToId(e.target.value)} />
          <TextField id="m-title" label="Topic" placeholder="e.g. Packaging & distribution intro" value={title} onChange={(e) => setTitle(e.target.value)} />
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField id="m-dt" type="datetime-local" label="Date & time" value={dateTime} onChange={(e) => setDateTime(e.target.value)} />
            <SelectField id="m-mode" label="Mode" options={[{ value: "in_person", label: "In person" }, { value: "online", label: "Online" }]}
              value={mode} onChange={(e) => setMode(e.target.value as "in_person" | "online")} />
          </div>
          <TextField id="m-loc" label={mode === "online" ? "Meeting link" : "Venue / area"} value={location} onChange={(e) => setLocation(e.target.value)} />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="m-agenda" className="t-label-m text-text-primary">Agenda (optional)</label>
            <textarea id="m-agenda" rows={2} maxLength={600} value={agenda} onChange={(e) => setAgenda(e.target.value)} className={inputClass(false)} />
          </div>
        </div>
      </Dialog>

      <Toast message={toast} onDone={() => setToast(null)} />
    </main>
  );
}
