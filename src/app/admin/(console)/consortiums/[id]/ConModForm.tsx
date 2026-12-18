"use client";
import { useActionState } from "react";
import { Alert, Button, inputClass } from "@/design/ui";
import { ConfirmSubmit } from "@/design/ConfirmSubmit";
import { moderateConsortium } from "../actions";
import type { AState } from "../../exchange/actions";

export function ConModForm({ id, to, label }: { id: string; to: string; label: string }) {
  const [st, act] = useActionState(moderateConsortium, null as AState);
  return (
    <form action={act} className="flex flex-col gap-3" data-con-moderate key={JSON.stringify(st?.values ?? {})}>
      <input type="hidden" name="id" value={id} />
      {st?.error && <Alert tone="error" title="Not done">{st.error}</Alert>}
      <label className="t-label-m flex flex-col gap-1.5" htmlFor="con-note">Note to the lead<span className="t-caption font-normal text-text-secondary">Required. Participants are told the status changed.</span>
        <textarea id="con-note" name="note" defaultValue={st?.values?.note} maxLength={1000} className={inputClass(false) + " min-h-24"} /></label>
      <div>{to === "suspended"
        ? <ConfirmSubmit label={label} variant="danger" title="Suspend this consortium?" body="The lead and participants can no longer change it, invite or share documents until it is reinstated." confirmLabel="Suspend" name="to" value={to} />
        : <><input type="hidden" name="to" value={to} /><Button>{label}</Button></>}</div>
    </form>
  );
}
