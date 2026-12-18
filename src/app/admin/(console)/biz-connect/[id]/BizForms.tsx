"use client";
import { useActionState } from "react";
import { Button } from "@/design/ui";
import { approveAction, contactedAction, rejectAction, type BState } from "../actions";

const field = "t-body-m min-h-11 w-full rounded-ds-md border border-border-strong bg-bg-surface px-3";
const Msg = ({ st }: { st: BState }) => st?.error ? <p role="alert" className="t-body-s text-status-error">{st.error}</p> : st?.done ? <p role="status" className="t-body-s text-status-success">{st.done}</p> : null;

export function BizForms({ id, status, chapters, categories, category, chapterId }: { id: string; status: string; chapters: { id: number; label: string }[]; categories: string[]; category: string; chapterId: number | null }) {
  const [c, cAct, cP] = useActionState<BState, FormData>(contactedAction, null);
  const [ap, apAct, apP] = useActionState<BState, FormData>(approveAction, null);
  const [rj, rjAct, rjP] = useActionState<BState, FormData>(rejectAction, null);
  const open = ["applied", "contacted"].includes(status);
  return (
    <div className="flex flex-col gap-6">
      {open && (
        <form action={cAct} className="flex flex-col gap-3 rounded-ds-lg border border-border-default bg-bg-surface p-4">
          <h2 className="t-h4">1. Contact and verify</h2>
          <input type="hidden" name="id" value={id} />
          <select name="channel" className={field} defaultValue="call"><option value="call">Phone call</option><option value="whatsapp">WhatsApp</option><option value="visit">In person</option></select>
          <textarea name="note" rows={2} maxLength={500} placeholder="What you verified about the business" className="t-body-m rounded-ds-md border border-border-strong px-3 py-2" />
          <Button type="submit" variant="secondary" disabled={cP} className="w-fit">{status === "contacted" ? "Record another contact" : "Mark as contacted"}</Button>
          <Msg st={c} />
        </form>
      )}
      {(open || status === "rejected" || status === "expired") && (
        <form action={apAct} className="flex flex-col gap-3 rounded-ds-lg border border-border-default bg-bg-surface p-4" data-biz-approve>
          <h2 className="t-h4">2. Allocate and approve</h2>
          <input type="hidden" name="id" value={id} />
          <label className="flex flex-col gap-1"><span className="t-label-m">Chapter</span>
            <select name="chapterId" className={field} defaultValue={chapterId ?? ""} required><option value="" disabled>Choose a chapter</option>{chapters.map((ch) => <option key={ch.id} value={ch.id}>{ch.label}</option>)}</select></label>
          <label className="flex flex-col gap-1"><span className="t-label-m">Business category</span>
            <select name="category" className={field} defaultValue={category}>{[category, ...categories.filter((x) => x !== category)].filter(Boolean).map((x) => <option key={x} value={x}>{x}</option>)}</select></label>
          <textarea name="note" rows={2} maxLength={600} placeholder="Approval note (optional)" className="t-body-m rounded-ds-md border border-border-strong px-3 py-2" />
          <Button type="submit" disabled={apP} className="w-fit">Approve</Button>
          <Msg st={ap} />
        </form>
      )}
      {(open || status === "approved") && (
        <form action={rjAct} className="flex flex-col gap-3 rounded-ds-lg border border-border-default bg-bg-surface p-4">
          <h2 className="t-h4">Decline</h2>
          <input type="hidden" name="id" value={id} />
          <textarea name="note" rows={2} maxLength={600} required placeholder="Reason the member will see" className="t-body-m rounded-ds-md border border-border-strong px-3 py-2" />
          <Button type="submit" variant="secondary" disabled={rjP} className="w-fit">Decline application</Button>
          <Msg st={rj} />
        </form>
      )}
    </div>
  );
}
