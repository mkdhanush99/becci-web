"use client";
import { useState, useTransition } from "react";
import { Button, cx } from "@/design/ui";
import { Dialog, Toast } from "@/design/interactive";
import { reportRecord, saveNote, setInterest, setReminder, toggleSave } from "../actions";
import { DateInput } from "@/design/DateInput";

type State = { saved: boolean; interest: string; note: string; remindOn: string };

export function RecordActions({ id, title, applyUrl, deadline, today, initial }: { id: string; title: string; applyUrl: string; deadline: string; today: string; initial: State }) {
  const [s, setS] = useState(initial);
  const [note, setNote] = useState(initial.note);
  const [remind, setRemind] = useState(initial.remindOn);
  const [toast, setToast] = useState<string | null>(null);
  const [tone, setTone] = useState<"success" | "error">("success");
  const [report, setReport] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, start] = useTransition();
  const say = (m: string, t: "success" | "error" = "success") => { setTone(t); setToast(m); };
  const err = (r: { error?: string }) => { if (r.error) { say(r.error, "error"); return true; } return false; };

  const share = async () => {
    const url = window.location.origin + window.location.pathname;
    try {
      if (navigator.share) await navigator.share({ title, url });
      else { await navigator.clipboard.writeText(url); say("Link copied. Only signed-in BECCI members can open it."); }
    } catch { /* closed the share sheet */ }
  };

  return (
    <div className="flex flex-col gap-5 rounded-ds-lg border border-border-default bg-bg-surface p-5" data-record-actions>
      {applyUrl && (
        <a href={applyUrl} target="_blank" rel="noopener noreferrer" className="t-label-m flex min-h-12 font-semibold items-center justify-center rounded-ds-md bg-action-primary px-4 text-text-on-inverse hover:bg-action-primary-hover" data-apply>
          View on the official portal<span className="sr-only"> (opens in a new tab)</span>
        </a>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="secondary" iconLeft="star" aria-pressed={s.saved} disabled={busy} className="!min-h-11"
          onClick={() => start(async () => { const r = await toggleSave(id); if (!err(r) && "saved" in r) { setS((x) => ({ ...x, saved: !!r.saved })); say(r.saved ? "Saved" : "Removed from saved"); } })}>
          {s.saved ? "Saved" : "Save"}
        </Button>
        <Button type="button" variant="secondary" iconLeft="share" className="!min-h-11" onClick={share}>Share</Button>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="t-label-m mb-1 text-text-primary">Is this useful to you?</legend>
        <div className="grid grid-cols-2 gap-2" role="group">
          {([["interested", "Interested"], ["not_interested", "Not interested"]] as const).map(([v, l]) => (
            <button key={v} type="button" aria-pressed={s.interest === v} disabled={busy}
              className={cx("t-label-m min-h-11 rounded-ds-md border px-3", s.interest === v ? "border-action-primary bg-bg-accent-soft text-text-accent" : "border-border-default text-text-primary hover:border-border-strong")}
              onClick={() => start(async () => { const next = s.interest === v ? "" : v; const r = await setInterest(id, next); if (!err(r)) { setS((x) => ({ ...x, interest: next })); say(next === "not_interested" ? "We will stop recommending this to you" : next ? "Marked as interested" : "Cleared"); } })}>
              {l}
            </button>
          ))}
        </div>
      </fieldset>

      <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await setReminder(id, remind); if (!err(r)) { setS((x) => ({ ...x, remindOn: remind })); say(remind ? "Reminder set. We will notify you on that day." : "Reminder removed"); } }); }}>
        <label htmlFor="remind" className="t-label-m text-text-primary">Deadline reminder</label>
        <div className="flex gap-2">
          <div className="min-w-0 flex-1"><DateInput id="remind" min={today} max={deadline || undefined} value={remind} onChange={(e) => setRemind(e.target.value)} className="t-body-m h-11 w-full min-w-0 rounded-ds-md border border-border-strong bg-bg-surface px-3 outline-none focus:border-2 focus:border-border-focus" /></div>
          <Button type="submit" variant="secondary" className="!min-h-11 shrink-0" disabled={busy || remind === s.remindOn}>{remind || !s.remindOn ? "Set" : "Remove"}</Button>
        </div>
        {deadline && <p className="t-caption text-text-tertiary">The deadline is {deadline}.</p>}
      </form>

      <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await saveNote(id, note); if (!err(r)) { setS((x) => ({ ...x, note })); say("Note saved"); } }); }}>
        <label htmlFor="note" className="t-label-m text-text-primary">Private note</label>
        <textarea id="note" rows={3} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Only you can see this note."
          className="t-body-m rounded-ds-md border border-border-strong bg-bg-surface px-3 py-2 outline-none focus:border-2 focus:border-border-focus" />
        <Button type="submit" variant="secondary" className="!min-h-11 self-start" disabled={busy || note === s.note}>Save note</Button>
      </form>

      <button type="button" className="t-label-m min-h-10 self-start text-text-secondary hover:text-text-primary hover:underline" onClick={() => setReport(true)}>Report incorrect information</button>

      <Dialog open={report} onClose={() => setReport(false)} title="Report incorrect information"
        actions={<>
          <Button type="button" variant="secondary" onClick={() => setReport(false)}>Cancel</Button>
          <Button type="button" disabled={busy} onClick={() => start(async () => { const r = await reportRecord(id, msg); if (!err(r)) { setReport(false); setMsg(""); say("Thank you. The BECCI team will review it."); } })}>Send report</Button>
        </>}>
        <label htmlFor="report-msg" className="t-body-s text-text-secondary">What looks wrong? For example a wrong deadline, a broken link or a closed tender.</label>
        <textarea id="report-msg" rows={4} maxLength={1000} value={msg} onChange={(e) => setMsg(e.target.value)} className="t-body-m mt-2 w-full rounded-ds-md border border-border-strong bg-bg-surface px-3 py-2 outline-none focus:border-2 focus:border-border-focus" />
      </Dialog>
      <Toast message={toast} tone={tone} onDone={() => setToast(null)} />
    </div>
  );
}
