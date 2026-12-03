"use client";
import { useActionState } from "react";
import { Button, cx, inputClass } from "@/design/ui";
import type { ReplyState } from "./actions";

export function ReplyForm({ action, phone, firstName }: { action: (s: ReplyState, fd: FormData) => Promise<ReplyState>; phone: string | null; firstName: string }) {
  const [st, act, pending] = useActionState(action, null);
  return (
    <form action={act} className="flex flex-col gap-4">
      <label htmlFor="reply" className="t-h4 text-text-primary">Reply</label>
      <textarea id="reply" name="body" rows={5} key={st?.body ?? (st?.done ? "sent" : "")} defaultValue={st?.body} placeholder={`Write to ${firstName}`}
        aria-invalid={!!st?.error || undefined} className={cx(inputClass(!!st?.error), "min-h-32")} />
      <fieldset className="flex flex-col gap-1">
        <legend className="t-label-m mb-1 text-text-primary">How should your reply reach them?</legend>
        <label className="t-body-m flex min-h-11 cursor-pointer items-center gap-3"><input type="radio" name="via" value="becci" defaultChecked className="size-5 accent-[var(--color-action-primary)]" />Through BECCI (your email and phone stay hidden)</label>
        <label className={cx("t-body-m flex min-h-11 items-center gap-3", phone ? "cursor-pointer" : "cursor-not-allowed text-text-tertiary")}>
          <input type="radio" name="via" value="phone" disabled={!phone} className="size-5 accent-[var(--color-action-primary)]" />
          {phone ? `Share my business phone (${phone}) with this person` : "Share my business phone (add one to your business first)"}
        </label>
      </fieldset>
      {st?.error && <p role="alert" className="t-body-s text-status-error">{st.error}</p>}
      {st?.done && <p role="status" className="t-body-s text-status-success">{st.done} It was emailed to them from BECCI.</p>}
      <div className="flex justify-end"><Button icon="arrow-right" disabled={pending}>{pending ? "Sending…" : "Send reply"}</Button></div>
    </form>
  );
}
