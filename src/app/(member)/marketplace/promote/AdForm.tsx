"use client";
import { useActionState } from "react";
import { Alert, Button } from "@/design/ui";
import { saveAdAction, type AdState } from "./actions";

export function AdForm({ businesses, initial }: { businesses: { id: string; name: string }[]; initial: { businessId: string; title: string; description: string } | null }) {
  const [st, act, p] = useActionState<AdState, FormData>(saveAdAction, null);
  const f = "t-body-m min-h-11 w-full rounded-ds-md border border-border-default bg-bg-surface px-3";
  return (
    <form action={act} className="flex flex-col gap-4" data-ad-form>
      {st?.error && <Alert tone="error" title="Not sent">{st.error}</Alert>}
      {st?.done && <Alert tone="success" title="Sent">{st.done}</Alert>}
      {businesses.length > 0 && <label className="flex flex-col gap-1.5"><span className="t-label-m">Business</span><select name="businessId" defaultValue={initial?.businessId ?? businesses[0].id} className={f}>{businesses.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}<option value="">Not linked to a business</option></select></label>}
      <label className="flex flex-col gap-1.5"><span className="t-label-m">Title</span><input name="title" maxLength={90} defaultValue={initial?.title} required className={f} /></label>
      <label className="flex flex-col gap-1.5"><span className="t-label-m">What you offer</span><textarea name="description" maxLength={600} rows={4} defaultValue={initial?.description} required className="t-body-m w-full rounded-ds-md border border-border-default bg-bg-surface px-3 py-2" /></label>
      <Button type="submit" disabled={p} className="w-fit">{initial ? "Send changes for approval" : "Send for approval"}</Button>
    </form>
  );
}
