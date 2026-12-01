"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { Button, btnClass, cx } from "@/design/ui";
import { Radio } from "@/design/interactive";
import { recordModeration } from "./actions";

export function DecisionForm({ itemKey, tab, escalated, canEscalate, readOnly, cancelHref }: { itemKey: string; tab: string; escalated: boolean; canEscalate: boolean; readOnly: boolean; cancelHref: string }) {
  const [st, act, pending] = useActionState(recordModeration, null);
  const [choice, setChoice] = useState("hide");
  if (readOnly) return <p className="t-body-s text-text-secondary">Your role can view the queue but not record actions.</p>;
  const needs = choice !== "approve";
  return (
    <form action={act} className="flex flex-col gap-2">
      <input type="hidden" name="key" value={itemKey} />
      <input type="hidden" name="tab" value={tab} />
      <fieldset className="flex flex-col">
        <legend className="t-label-m mb-2 text-text-primary">Action</legend>
        <Radio name="action" value="approve" label="Approve — keep visible" checked={choice === "approve"} onChange={setChoice} />
        <Radio name="action" value="hide" label="Temporarily hide and request correction from member" checked={choice === "hide"} onChange={setChoice} />
        <Radio name="action" value="remove" label="Remove" checked={choice === "remove"} onChange={setChoice} />
        {!escalated && canEscalate && <Radio name="action" value="escalate" label="Escalate to Super admin" checked={choice === "escalate"} onChange={setChoice} />}
      </fieldset>
      {needs && (
        <div className="mt-3 flex flex-col gap-2">
          <div className="flex items-center justify-between"><label htmlFor="mod-msg" className="t-label-m text-text-primary">{choice === "escalate" ? "Note to the Super admin" : "Message to member (sent with the request)"}</label><span className="t-caption text-text-secondary">Required</span></div>
          <textarea id="mod-msg" name="message" rows={2} required minLength={5} maxLength={600}
            className={cx("t-body-m w-full rounded-ds-md border bg-bg-surface px-4 py-3 text-text-primary outline-none focus:border-2 focus:border-border-focus", st?.error ? "border-2 border-status-error" : "border-border-strong")} />
        </div>
      )}
      {st?.error && <p role="alert" className="t-body-s text-status-error">{st.error}</p>}
      <div className="mt-4 flex gap-3">
        <Link href={cancelHref} className={btnClass("secondary")}>Cancel</Link>
        <Button disabled={pending} icon="arrow-right">Record action</Button>
      </div>
      <p className="t-caption mt-2 text-text-secondary">Recorded in the audit log with your name, reason and time.</p>
    </form>
  );
}
