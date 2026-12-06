"use client";
// 1:1 meetings tab: waiting on you, upcoming, to close, and history. Requests go only to connections.
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, ButtonLink, Card, EmptyState, Icon, StatusPill, TextField, SelectField, cx, inputClass } from "@/design/ui";
import { Chip, Dialog, Toast } from "@/design/interactive";
import type { MeetingView } from "@/lib/one-to-one";
import { answerMeeting, cancelMeeting, markMeetingMet, proposeMeetingTime, requestMeeting } from "./actions";

type Peer = { id: string; name: string; business: string };
type Err = { error: string; field?: string } | null;
const DURATIONS = [30, 45, 60, 90];
const istToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const istParts = (iso: string) => {
  const d = new Date(iso);
  return { date: d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }), time: d.toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" }) };
};
const STATUS: Record<MeetingView["status"], { label: string; tone: "info" | "success" | "neutral" | "error" | "warning" }> = {
  requested: { label: "Requested", tone: "info" }, accepted: { label: "Accepted", tone: "success" }, completed: { label: "Met", tone: "neutral" },
  declined: { label: "Declined", tone: "error" }, cancelled: { label: "Cancelled", tone: "error" },
};

export function OneToOne({ meetings, peers, openRequest, setOpenRequest }: { meetings: MeetingView[]; peers: Peer[]; openRequest: boolean; setOpenRequest: (v: boolean) => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [toast, setToast] = useState<string | null>(null);
  const [err, setErr] = useState<Err>(null);
  const [propose, setPropose] = useState<MeetingView | null>(null);
  const [reason, setReason] = useState<{ m: MeetingView; kind: "decline" | "cancel" } | null>(null);
  const [sent, setSent] = useState(0); // remounts the request form empty after each sent request

  const waiting = meetings.filter((m) => m.status === "requested" && m.awaitingMe);
  const upcoming = meetings.filter((m) => (m.status === "accepted" && !m.past) || (m.status === "requested" && m.awaitingThem));
  const toClose = meetings.filter((m) => m.status === "accepted" && m.past);
  const history = meetings.filter((m) => ["declined", "cancelled", "completed"].includes(m.status)).reverse();
  const met = meetings.filter((m) => m.status === "completed").length;

  const run = (fn: () => Promise<{ ok: true } | { error: string; field?: string }>, msg: string, after?: () => void) => start(async () => {
    setErr(null);
    const r = await fn();
    if ("error" in r) { setErr(r); return; }
    after?.(); setToast(msg); router.refresh();
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="ds-stagger grid grid-cols-3 gap-2 sm:max-w-xl">
        {[["Waiting for you", waiting.length], ["Upcoming", upcoming.filter((m) => m.status === "accepted").length], ["Met (60 days)", met]].map(([l, n], i) => (
          <div key={l as string} style={{ ["--i" as string]: i }} className="rounded-ds-md border border-border-default bg-bg-surface px-3 py-2.5">
            <p className="font-serif4 text-[26px] font-semibold leading-8 text-text-primary tabular-nums">{n}</p>
            <p className="t-caption text-text-secondary">{l}</p>
          </div>
        ))}
      </div>

      {err && !openRequest && !propose && !reason && <Alert tone="error" title="Could not update the meeting">{err.error}</Alert>}

      {meetings.length === 0 && (
        <Card>
          <EmptyState icon="calendar" title={peers.length ? "No 1:1 meetings yet" : "Connect first, then meet"}
            action={peers.length ? <Button type="button" iconLeft="plus" onClick={() => setOpenRequest(true)}>Request your first 1:1</Button> : <ButtonLink href="/connections" variant="secondary">Open Connections</ButtonLink>}>
            {peers.length ? "Meet a connection to exchange referrals and explore working together." : "You can request a 1:1 with members you're connected with. Connect from the Connections page."}
          </EmptyState>
        </Card>
      )}

      <Section title="Waiting for your answer" items={waiting}>
        {(m) => <>
          <Button type="button" className="!min-h-10 !px-4" disabled={pending} onClick={() => run(() => answerMeeting(m.id, "accept"), "Meeting accepted. Add it to your calendar.")}>Accept</Button>
          {m.canPropose && <Button type="button" variant="secondary" className="!min-h-10 !px-3" disabled={pending} onClick={() => { setErr(null); setPropose(m); }}>Propose new time</Button>}
          <Button type="button" variant="ghost" className="!min-h-10 !px-3" disabled={pending} onClick={() => { setErr(null); setReason({ m, kind: "decline" }); }}>Decline</Button>
        </>}
      </Section>

      <Section title="Upcoming" items={upcoming}>
        {(m) => m.status === "accepted" ? <>
          {m.mode === "online" && <a href={m.place} target="_blank" rel="noopener noreferrer" className={cx("t-label-m inline-flex min-h-10 items-center gap-2 rounded-ds-md bg-action-primary px-4 text-text-on-inverse ds-motion hover:bg-action-primary-hover")}><Icon name="link" size={16} />Join meeting</a>}
          <a href={`/api/meetings/${m.id}/ics`} className="t-label-m inline-flex min-h-10 items-center gap-2 rounded-ds-md border border-border-strong bg-bg-surface px-3 text-text-primary ds-motion hover:bg-bg-muted"><Icon name="calendar" size={16} />Add to calendar</a>
          {m.canPropose && <Button type="button" variant="secondary" className="!min-h-10 !px-3" disabled={pending} onClick={() => { setErr(null); setPropose(m); }}>Change time</Button>}
          <Button type="button" variant="ghost" className="!min-h-10 !px-3" disabled={pending} onClick={() => { setErr(null); setReason({ m, kind: "cancel" }); }}>Cancel</Button>
        </> : <>
          <span className="t-body-s text-text-secondary">Waiting for {m.peer.name.split(" ")[0]} to answer.</span>
          <Button type="button" variant="ghost" className="!min-h-10 !px-3" disabled={pending} onClick={() => run(() => cancelMeeting(m.id, ""), "Request withdrawn")}>Withdraw request</Button>
        </>}
      </Section>

      <Section title="Did it happen?" items={toClose}>
        {(m) => <>
          <Button type="button" className="!min-h-10 !px-4" disabled={pending} onClick={() => run(() => markMeetingMet(m.id), "Marked as met")}>We met</Button>
          <Button type="button" variant="ghost" className="!min-h-10 !px-3" disabled={pending} onClick={() => { setErr(null); setReason({ m, kind: "cancel" }); }}>It didn&apos;t happen</Button>
        </>}
      </Section>

      {history.length > 0 && (
        <details className="group rounded-ds-lg border border-border-default bg-bg-surface">
          <summary className="t-h4 flex min-h-12 cursor-pointer list-none items-center justify-between px-5 py-3">History ({history.length})<Icon name="chevron-down" size={18} className="text-text-tertiary transition-transform group-open:rotate-180" /></summary>
          <ul className="divide-y divide-border-subtle border-t border-border-subtle">{history.map((m) => <li key={m.id}><Row m={m} /></li>)}</ul>
        </details>
      )}

      <RequestDialog key={sent} open={openRequest} peers={peers} pending={pending} err={err}
        onClose={() => { setOpenRequest(false); setErr(null); }}
        onSubmit={(i) => run(() => requestMeeting(i), "Request sent. You'll be told when they answer.", () => { setOpenRequest(false); setSent((n) => n + 1); })} />

      <ProposeDialog m={propose} pending={pending} err={err} onClose={() => { setPropose(null); setErr(null); }}
        onSubmit={(i) => run(() => proposeMeetingTime(propose!.id, i), "New time sent", () => setPropose(null))} />

      <ReasonDialog r={reason} pending={pending} err={err} onClose={() => { setReason(null); setErr(null); }}
        onSubmit={(note) => run(() => reason!.kind === "decline" ? answerMeeting(reason!.m.id, "decline", note) : cancelMeeting(reason!.m.id, note), reason?.kind === "decline" ? "Request declined" : "Meeting cancelled", () => setReason(null))} />

      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}

function Section({ title, items, children }: { title: string; items: MeetingView[]; children: (m: MeetingView) => React.ReactNode }) {
  if (!items.length) return null;
  return (
    <section className="flex flex-col gap-3" aria-label={title}>
      <h2 className="t-h3 text-text-primary">{title} <span className="t-body-s text-text-tertiary">({items.length})</span></h2>
      <ul className="ds-stagger divide-y divide-border-subtle overflow-hidden rounded-ds-lg border border-border-default bg-bg-surface">
        {items.map((m, i) => <li key={m.id} style={{ ["--i" as string]: i }}><Row m={m}>{children(m)}</Row></li>)}
      </ul>
    </section>
  );
}

function Row({ m, children }: { m: MeetingView; children?: React.ReactNode }) {
  const s = STATUS[m.status];
  const closed = ["declined", "cancelled", "completed"].includes(m.status);
  return (
    <article className="flex gap-4 px-4 py-4 sm:px-5">
      <div className={cx("flex size-14 shrink-0 flex-col items-center justify-center rounded-ds-md text-center", closed ? "bg-bg-muted text-text-secondary" : "bg-bg-inverse text-text-on-inverse")} aria-hidden>
        <span className={cx("t-label-s uppercase", closed ? "" : "text-signature-gold")}>{m.month}</span>
        <span className="font-serif4 text-[22px] font-semibold leading-6">{m.day}</span>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill tone={s.tone}>{m.status === "requested" && m.proposals > 0 ? "New time proposed" : s.label}</StatusPill>
          <StatusPill tone="neutral">{m.mode === "online" ? "Online" : "In person"}</StatusPill>
          <span className="t-caption ml-auto text-text-tertiary">{m.ref}</span>
        </div>
        <div className="min-w-0">
          <h3 className={cx("t-h4 break-words text-text-primary", m.status === "cancelled" && "line-through decoration-1")}>{m.topic}</h3>
          <p className="t-body-s text-text-secondary">With {m.peer.name}{m.peer.business ? ` · ${m.peer.business}` : ""}</p>
          <p className="t-body-s text-text-secondary"><span className="whitespace-nowrap">{m.time} IST</span> · {m.minutes} min · <span className="break-words">{m.mode === "online" ? (m.status === "accepted" ? "Video call" : "Video call (link shared on acceptance)") : m.place}</span></p>
        </div>
        {m.agenda && <p className="t-body-s whitespace-pre-line break-words text-text-secondary">{m.agenda}</p>}
        {m.note && closed && <p className="t-body-s text-text-secondary">{m.closedByMe ? "Your reason" : "Reason"}: {m.note}</p>}
        {children && <div className="flex flex-wrap items-center gap-2 pt-1">{children}</div>}
      </div>
    </article>
  );
}

function WhenFields({ date, setDate, time, setTime, minutes, setMinutes, err }: { date: string; setDate: (v: string) => void; time: string; setTime: (v: string) => void; minutes: number; setMinutes: (v: number) => void; err: Err }) {
  return <>
    <div className="grid gap-3 sm:grid-cols-2">
      <TextField id="m-date" type="date" label="Date" min={istToday()} value={date} onChange={(e) => setDate(e.target.value)} error={err?.field === "date" ? err.error : undefined} />
      <TextField id="m-time" type="time" label="Time (IST)" step={900} value={time} onChange={(e) => setTime(e.target.value)} />
    </div>
    <div className="flex flex-col gap-2">
      <span className="t-label-m text-text-primary">How long</span>
      <div className="flex flex-wrap gap-2">{DURATIONS.map((d) => <Chip key={d} label={`${d} min`} selected={minutes === d} onToggle={() => setMinutes(d)} />)}</div>
    </div>
  </>;
}

function RequestDialog({ open, peers, pending, err, onClose, onSubmit }: { open: boolean; peers: Peer[]; pending: boolean; err: Err; onClose: () => void; onSubmit: (i: { inviteeId: string; topic: string; agenda: string; mode: string; place: string; date: string; time: string; minutes: number }) => void }) {
  const [inviteeId, setInvitee] = useState(""); const [topic, setTopic] = useState(""); const [agenda, setAgenda] = useState("");
  const [mode, setMode] = useState<"in_person" | "online">("in_person"); const [place, setPlace] = useState("");
  const [date, setDate] = useState(""); const [time, setTime] = useState("10:00"); const [minutes, setMinutes] = useState(45);
  const f = (k: string) => (err?.field === k ? err.error : undefined);
  return (
    <Dialog open={open} onClose={onClose} title="Request a 1:1 meeting"
      actions={<><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="button" disabled={pending} onClick={() => onSubmit({ inviteeId, topic, agenda, mode, place, date, time, minutes })}>{pending ? "Sending…" : "Send request"}</Button></>}>
      <div className="flex flex-col gap-4">
        {err && !err.field && <Alert tone="error" title={err.error} />}
        <SelectField id="m-peer" label="Meet with" placeholder="Choose a connection" value={inviteeId} onChange={(e) => setInvitee(e.target.value)} error={f("inviteeId")}
          options={peers.map((p) => ({ value: p.id, label: p.business ? `${p.name} · ${p.business}` : p.name }))} />
        <TextField id="m-topic" label="What it's about" placeholder="e.g. Packaging supply for festive season" maxLength={120} value={topic} onChange={(e) => setTopic(e.target.value)} error={f("topic")} />
        <WhenFields date={date} setDate={setDate} time={time} setTime={setTime} minutes={minutes} setMinutes={setMinutes} err={err} />
        <div className="flex flex-col gap-2">
          <span className="t-label-m text-text-primary">Where</span>
          <div className="flex flex-wrap gap-2"><Chip label="In person" selected={mode === "in_person"} onToggle={() => setMode("in_person")} /><Chip label="Online" selected={mode === "online"} onToggle={() => setMode("online")} /></div>
        </div>
        <TextField id="m-place" label={mode === "online" ? "Meeting link" : "Venue or area"} placeholder={mode === "online" ? "https://meet.google.com/…" : "e.g. Taj Deccan lobby, Banjara Hills"} value={place} onChange={(e) => setPlace(e.target.value)} error={f("place")}
          hint={mode === "online" ? "Shared with them only after they accept." : undefined} />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="m-agenda" className="t-label-m text-text-primary">Agenda <span className="text-text-tertiary">(optional)</span></label>
          <textarea id="m-agenda" rows={3} maxLength={600} value={agenda} onChange={(e) => setAgenda(e.target.value)} className={inputClass(false)} placeholder="What you'd like to cover" />
        </div>
      </div>
    </Dialog>
  );
}

function ProposeDialog({ m, pending, err, onClose, onSubmit }: { m: MeetingView | null; pending: boolean; err: Err; onClose: () => void; onSubmit: (i: { date: string; time: string; minutes: number }) => void }) {
  const init = m ? istParts(m.startsAt) : { date: "", time: "10:00" };
  const [key, setKey] = useState<string | null>(null);
  const [date, setDate] = useState(init.date); const [time, setTime] = useState(init.time); const [minutes, setMinutes] = useState(m?.minutes ?? 45);
  if (m && key !== m.id) { setKey(m.id); setDate(init.date); setTime(init.time); setMinutes(m.minutes); }
  return (
    <Dialog open={!!m} onClose={onClose} title="Propose a new time"
      actions={<><Button type="button" variant="secondary" onClick={onClose}>Keep current time</Button><Button type="button" disabled={pending} onClick={() => onSubmit({ date, time, minutes })}>{pending ? "Sending…" : "Send new time"}</Button></>}>
      <div className="flex flex-col gap-4">
        {err && err.field !== "date" && <Alert tone="error" title={err.error} />}
        <p className="t-body-s text-text-secondary">{m?.peer.name} will be asked to accept the new time. A meeting can be rescheduled up to 3 times.</p>
        <WhenFields date={date} setDate={setDate} time={time} setTime={setTime} minutes={minutes} setMinutes={setMinutes} err={err} />
      </div>
    </Dialog>
  );
}

function ReasonDialog({ r, pending, err, onClose, onSubmit }: { r: { m: MeetingView; kind: "decline" | "cancel" } | null; pending: boolean; err: Err; onClose: () => void; onSubmit: (note: string) => void }) {
  const [note, setNote] = useState("");
  const decline = r?.kind === "decline";
  const required = !decline && r?.m.status === "accepted";
  return (
    <Dialog open={!!r} onClose={onClose} tone="destructive" title={decline ? "Decline this request?" : "Cancel this meeting?"}
      actions={<><Button type="button" variant="secondary" onClick={onClose}>Go back</Button><Button type="button" variant="danger" disabled={pending} onClick={() => { onSubmit(note); setNote(""); }}>{decline ? "Decline" : "Cancel meeting"}</Button></>}>
      <div className="flex flex-col gap-3">
        <p className="t-body-m text-text-secondary">{r?.m.peer.name} will be told{decline ? " you declined" : " the meeting is cancelled"}.</p>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="m-note" className="t-label-m text-text-primary">Reason {required ? "" : <span className="text-text-tertiary">(optional)</span>}</label>
          <textarea id="m-note" rows={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} className={inputClass(err?.field === "note")} placeholder={decline ? "e.g. Travelling that week — happy to meet next month" : "e.g. Client visit moved to that slot"} />
          {err && <p className="t-caption text-status-error">{err.error}</p>}
        </div>
      </div>
    </Dialog>
  );
}
