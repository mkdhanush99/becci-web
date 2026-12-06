"use client";
// Admin event forms: create (keeps typed values on error), pass check-in (scan opens this page with the pass
// filled in; the organiser confirms) and cancel with a reason.
import { useActionState, useState } from "react";
import { Alert, Button, inputClass } from "@/design/ui";
import { Dialog } from "@/design/interactive";
import { cancelEventAction, checkInPassAction, createEventAction, type EState } from "./actions";

const label = "t-label-m text-text-primary";

export function CreateEventForm({ min, chapters = [], chapter = "" }: { min: string; chapters?: { id: number; name: string }[]; chapter?: string }) {
  const [st, act, pending] = useActionState(createEventAction, null);
  const v = st?.values ?? { chapterId: chapter };
  return (
    <form action={act} className="flex flex-col gap-4 rounded-ds-lg border border-border-default bg-bg-surface p-5">
      <h2 className="t-h3 text-text-primary">Schedule an event</h2>
      {st?.error && <p role="alert" className="t-body-s text-status-error">{st.error}</p>}
      <div key={JSON.stringify(v)} className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-1.5 md:col-span-2"><label htmlFor="ev-title" className={label}>Title</label><input id="ev-title" name="title" defaultValue={v.title} required className={inputClass(false)} placeholder="Hyderabad chapter monthly meeting" /></div>
        <div className="flex flex-col gap-1.5 md:col-span-2"><label htmlFor="ev-chapter" className={label}>Chapter</label>
          <select id="ev-chapter" name="chapterId" defaultValue={v.chapterId ?? ""} className={inputClass(false)}>
            <option value="">BECCI-wide (all members)</option>
            {chapters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select></div>
        <div className="flex flex-col gap-1.5"><label htmlFor="ev-date" className={label}>Starts (Indian time)</label><input id="ev-date" name="date" type="datetime-local" min={min} defaultValue={v.date} required className={inputClass(false)} /></div>
        <div className="flex flex-col gap-1.5"><label htmlFor="ev-loc" className={label}>Venue or online link</label><input id="ev-loc" name="location" defaultValue={v.location} required className={inputClass(false)} /></div>
        <div className="flex flex-col gap-1.5 md:col-span-2"><label htmlFor="ev-desc" className={label}>Agenda <span className="text-text-secondary">(optional)</span></label><textarea id="ev-desc" name="description" rows={2} maxLength={800} defaultValue={v.description} className={inputClass(false)} /></div>
      </div>
      <p className="t-caption text-text-secondary">Members register from the chapter calendar and receive a personal entry pass by email. Registered members get a reminder the day before.</p>
      <Button type="submit" disabled={pending} className="w-fit">{pending ? "Creating…" : "Create event"}</Button>
    </form>
  );
}

export function PassCheckIn({ eventId, initial, disabled }: { eventId: number; initial: string; disabled?: string }) {
  const [st, act, pending] = useActionState(checkInPassAction.bind(null, eventId), null);
  return (
    <form action={act} className="flex flex-col gap-3 rounded-ds-lg border border-border-default bg-bg-surface p-5">
      <h2 className="t-h3 text-text-primary">Check in by entry pass</h2>
      <p className="t-body-s text-text-secondary">Scan the member&apos;s pass with this phone&apos;s camera, or type the reference printed under it (EVT-…), then confirm.</p>
      {disabled ? <p className="t-body-s text-text-secondary">{disabled}</p> : <>
        <label htmlFor="pass" className={label}>Pass or reference</label>
        <input id="pass" name="pass" defaultValue={initial} autoComplete="off" spellCheck={false} className={inputClass(!!(st && !st.ok)) + " font-mono"} />
        <Button type="submit" disabled={pending} className="w-fit">{pending ? "Checking…" : "Check in"}</Button>
        <div aria-live="polite">
          {st && (st.ok
            ? <Alert tone="success" title={st.already ? `${st.name} was already checked in` : `${st.name} is checked in`} />
            : <Alert tone="error" title="Not checked in">{st.error}</Alert>)}
        </div>
      </>}
    </form>
  );
}

export function CancelEvent({ eventId, title, told }: { eventId: number; title: string; told: number }) {
  const [open, setOpen] = useState(false);
  const [st, act, pending] = useActionState(cancelEventAction.bind(null, eventId), null as EState);
  return (
    <>
      <Button type="button" variant="secondary" onClick={() => setOpen(true)}>Cancel event</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={`Cancel ${title}?`} tone="destructive">
        <form action={act} className="flex flex-col gap-3">
          <p className="t-body-m text-text-secondary">{told ? `${told} member${told === 1 ? "" : "s"} who registered or said maybe will be told by email and notification.` : "No one has registered yet."} This cannot be undone.</p>
          <label htmlFor="reason" className={label}>Reason shown to members</label>
          <textarea id="reason" name="reason" rows={2} maxLength={300} defaultValue={st?.values?.reason} className={inputClass(!!st?.error)} />
          {st?.error && <p role="alert" className="t-body-s text-status-error">{st.error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Keep event</Button>
            <Button type="submit" disabled={pending}>{pending ? "Cancelling…" : "Cancel event"}</Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
