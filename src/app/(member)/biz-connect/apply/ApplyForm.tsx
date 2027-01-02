"use client";
import { useActionState, useState } from "react";
import { Alert, Button } from "@/design/ui";
import { CATEGORY_IDS } from "@/lib/business";
import { applyAction, type ApplyState } from "./actions";

export function ApplyForm({ businesses, district }: { businesses: { id: string; name: string; categories: string[] }[]; district: string }) {
  const [state, act, pending] = useActionState<ApplyState, FormData>(applyAction, null);
  const [bizId, setBizId] = useState(businesses[0]?.id ?? "");
  const cats = businesses.find((b) => b.id === bizId)?.categories ?? [];
  const field = "t-body-m h-11 w-full rounded-ds-md border border-border-default bg-bg-surface px-3";
  return (
    <form action={act} className="flex flex-col gap-4" data-biz-apply>
      {state?.error && <Alert tone="error" title="Not sent">{state.error}</Alert>}
      <label className="flex flex-col gap-1.5"><span className="t-label-m text-text-primary">Your business</span>
        <select name="businessId" value={bizId} onChange={(e) => setBizId(e.target.value)} className={field} required>
          {businesses.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1.5"><span className="t-label-m text-text-primary">Business category</span>
        <span className="t-caption text-text-secondary">Each chapter admits one member per business category, so members refer business to each other instead of competing.</span>
        <select key={bizId} name="businessCategory" defaultValue={cats[0] ?? ""} className={field} required>
          <option value="" disabled>Choose a category</option>
          {(cats.length ? [...cats, ...CATEGORY_IDS.filter((c) => !cats.includes(c))] : CATEGORY_IDS).map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1.5"><span className="t-label-m text-text-primary">City or town where you do business</span>
        <input name="city" maxLength={80} placeholder={district || "City or town"} className={field} />
      </label>
      <label className="flex flex-col gap-1.5"><span className="t-label-m text-text-primary">Anything the Membership Officer should know <span className="font-normal text-text-secondary">(optional)</span></span>
        <textarea name="note" maxLength={600} rows={3} className="t-body-m w-full rounded-ds-md border border-border-default bg-bg-surface px-3 py-2" />
      </label>
      <label className="flex items-start gap-3">
        <input type="checkbox" name="agree" className="mt-1 size-5" required />
        <span className="t-body-s text-text-secondary">I run an active business, I will take part in weekly chapter meetings, and I agree to Biz Connect rules, chapter discipline and networking protocols.</span>
      </label>
      <Button type="submit" disabled={pending} className="w-fit">{pending ? "Sending…" : "Apply for Biz Connect Membership"}</Button>
    </form>
  );
}
