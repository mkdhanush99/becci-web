"use client";
import { useActionState, useState } from "react";
import { STAGE_LABEL, type Stage } from "@/lib/scheme-stages";
import { moveApplication, type MoveState } from "./actions";

export function MoveForm({ id, stage, stages }: { id: number; stage: string; stages: readonly Stage[] }) {
  const [state, action, pending] = useActionState<MoveState, FormData>(moveApplication, null);
  // Controlled, so a refused change keeps what the admin chose and typed.
  const [to, setTo] = useState(stage);
  const [reason, setReason] = useState("");
  return (
    <details className="group mt-2" data-move={id}>
      <summary className="t-caption cursor-pointer select-none text-text-accent">Change status</summary>
      <form action={action} className="mt-2 flex flex-col gap-2">
        <input type="hidden" name="id" value={id} />
        <label className="flex flex-col gap-1"><span className="t-caption text-text-secondary">New status</span>
          <select name="to" value={to} onChange={(e) => setTo(e.target.value)} className="field t-body-s h-9 rounded-ds-sm border border-border-strong bg-bg-surface px-2">{stages.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}</select>
        </label>
        <label className="flex flex-col gap-1"><span className="t-caption text-text-secondary">Reason (kept in the audit log)</span>
          <input name="reason" value={reason} onChange={(e) => setReason(e.target.value)} required minLength={3} maxLength={300} className="field t-body-s h-9 rounded-ds-sm border border-border-strong bg-bg-surface px-2" placeholder="e.g. Department confirmed by email" />
        </label>
        <button disabled={pending} className="t-label-m h-9 rounded-full bg-action-primary px-4 text-text-on-inverse disabled:opacity-60">{pending ? "Saving…" : "Save"}</button>
        {state?.error && <p className="t-caption text-status-error" role="alert">{state.error}</p>}
      </form>
    </details>
  );
}
