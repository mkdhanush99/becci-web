"use client";
import { useActionState, useEffect, useState } from "react";
import { Button, Icon, cx } from "@/design/ui";
import { Dialog, Radio } from "@/design/interactive";
import { addNote, revealField, setSuspension, type NoteState } from "./actions";

const REASONS = ["Account recovery request", "Duplicate investigation", "Member asked for support"];

export function RevealRows({ memberId, rows, canReveal }: { memberId: string; rows: { field: string; label: string; masked: string }[]; canReveal: boolean }) {
  const [ask, setAsk] = useState<{ field: string; label: string } | null>(null);
  const [reason, setReason] = useState("");
  const [shown, setShown] = useState<Record<string, { value: string; until: number }>>({});
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => { tick((n) => n + 1); setShown((s) => Object.fromEntries(Object.entries(s).filter(([, v]) => v.until > Date.now()))); }, 1000); return () => clearInterval(t); }, []);
  const go = async () => {
    if (!ask || !reason) { setErr("Choose a reason."); return; }
    setBusy(true);
    const r = await revealField(memberId, ask.field, reason);
    setBusy(false);
    if (r.error) { setErr(r.error); return; }
    setShown((s) => ({ ...s, [ask.field]: { value: r.value ?? "", until: Date.now() + 5 * 60_000 } }));
    setAsk(null); setReason(""); setErr("");
  };
  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_480px]">
      <dl className="h-fit overflow-hidden rounded-ds-md border border-border-default bg-bg-surface">
        {rows.map((r) => {
          const s = shown[r.field];
          const left = s ? Math.max(0, Math.ceil((s.until - Date.now()) / 1000)) : 0;
          return (
            <div key={r.field} className="grid grid-cols-[180px_1fr_auto] items-center gap-4 border-b border-border-subtle px-5 py-3 last:border-0">
              <dt className="t-body-m text-text-secondary">{r.label}</dt>
              <dd className="t-body-m min-w-0 break-words text-text-primary" data-testid={`field-${r.field}`}>{s ? <>{s.value} <span className="t-caption ml-2 text-status-warning">hides in {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</span></> : r.masked}</dd>
              <span>{r.field.startsWith("_") ? null : canReveal && !s && (
                <button type="button" onClick={() => { setAsk(r); setErr(""); }} className="t-label-m flex items-center gap-1.5 text-text-accent hover:underline"><Icon name="eye" size={18} />Reveal</button>
              )}</span>
            </div>
          );
        })}
      </dl>
      {ask && (
        <section role="dialog" aria-label={`Reveal ${ask.label.toLowerCase()}?`} className="elev-overlay h-fit rounded-ds-lg bg-bg-surface p-6">
          <h2 className="t-h3 text-text-primary">Reveal {ask.label.toLowerCase()}?</h2>
          <p className="t-body-m mt-3 text-text-secondary">Choose a reason. Your name, the reason and the time are recorded in the audit log and visible to auditors.</p>
          <fieldset className="mt-3"><legend className="sr-only">Reason</legend>{REASONS.map((x) => <Radio key={x} name="reason" value={x} label={x} checked={reason === x} onChange={setReason} />)}</fieldset>
          {err && <p role="alert" className="t-body-s mt-2 text-status-error">{err}</p>}
          <div className="mt-5 flex justify-end gap-3">
            <Button type="button" variant="secondary" onClick={() => { setAsk(null); setReason(""); }}>Cancel</Button>
            <Button type="button" onClick={go} disabled={busy}>Reveal for 5 minutes</Button>
          </div>
        </section>
      )}
    </div>
  );
}

function TextDialog({ open, onClose, title, lead, label, action, hidden, submit, tone }: { open: boolean; onClose: () => void; title: string; lead: string; label: string; action: (s: NoteState, fd: FormData) => Promise<NoteState>; hidden: Record<string, string>; submit: string; tone?: "destructive" }) {
  const [st, act, pending] = useActionState(action, null);
  useEffect(() => { if (st?.done) onClose(); }, [st]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Dialog open={open} onClose={onClose} title={title} tone={tone}>
      <form action={act} className="flex flex-col gap-3">
        {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
        <p>{lead}</p>
        <label htmlFor={`dlg-${submit}`} className="t-label-m text-text-primary">{label}</label>
        <textarea id={`dlg-${submit}`} name="body" rows={3} required className={cx("t-body-m w-full rounded-ds-md border bg-bg-surface px-4 py-3 text-text-primary outline-none focus:border-2 focus:border-border-focus", st?.error ? "border-2 border-status-error" : "border-border-strong")} />
        {st?.error && <p role="alert" className="t-body-s text-status-error">{st.error}</p>}
        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant={tone === "destructive" ? "danger" : "primary"} disabled={pending}>{submit}</Button>
        </div>
      </form>
    </Dialog>
  );
}

export function RecordActions({ memberId, suspended, canSuspend, canNote }: { memberId: string; suspended: boolean; canSuspend: boolean; canNote: boolean }) {
  const [open, setOpen] = useState<"" | "dupe" | "note" | "suspend">("");
  const close = () => setOpen("");
  return (
    <div className="flex flex-wrap gap-3">
      {canNote && <><Button variant="secondary" onClick={() => setOpen("dupe")}>Flag duplicate</Button><Button variant="secondary" onClick={() => setOpen("note")}>Add note</Button></>}
      {canSuspend && <Button variant={suspended ? "primary" : "danger"} onClick={() => setOpen("suspend")}>{suspended ? "Restore…" : "Suspend…"}</Button>}
      {open === "dupe" && <TextDialog open onClose={close} title="Flag as possible duplicate" lead="The flag appears on the dashboard until a Membership officer resolves it. The member is not told." label="Which registration may this duplicate, and why?" action={addNote} hidden={{ memberId, kind: "duplicate" }} submit="Flag duplicate" />}
      {open === "note" && <TextDialog open onClose={close} title="Add internal note" lead="Notes are visible to admins only and recorded in the audit log." label="Note" action={addNote} hidden={{ memberId, kind: "note" }} submit="Save note" />}
      {open === "suspend" && <TextDialog open onClose={close} title={suspended ? "Restore this account?" : "Suspend this account?"} tone={suspended ? undefined : "destructive"}
        lead={suspended ? "The member returns to the status they had before the suspension and is notified." : "The member is told the concern and given time to respond. Their Passport stops showing while suspended."}
        label="Reason (recorded in the audit log and sent to the member)" action={setSuspension} hidden={{ memberId, ...(suspended ? { restore: "1" } : {}) }} submit={suspended ? "Restore account" : "Suspend account"} />}
    </div>
  );
}
