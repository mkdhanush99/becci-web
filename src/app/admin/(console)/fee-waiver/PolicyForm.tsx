"use client";
// Fee waiver policy form. Nothing is pre-filled except the current saved version; the server checks every rule again.
import { useActionState, useState } from "react";
import { Alert, Button, inputClass } from "@/design/ui";
import { savePolicy, type PState } from "./actions";
import { DateInput } from "@/design/DateInput";

type Init = { enabled: boolean; title: string; mode: string; value: number; categories: number[]; windowFrom: string; windowTo: string; cap: number | null; approvalRef: string; approvedOn: string; note: string } | null;

export function PolicyForm({ init, categories, modes }: { init: Init; categories: { id: number; name: string; fee: number }[]; modes: Record<string, string> }) {
  const [st, act, pending] = useActionState(savePolicy, null as PState);
  const v = st?.values;
  const [mode, setMode] = useState(v?.mode ?? init?.mode ?? "full");
  const cats = v ? v.categories.split(",").filter(Boolean).map(Number) : init?.categories ?? [];
  const f = "flex flex-col gap-1.5";
  return (
    <form action={act} key={JSON.stringify(v ?? init ?? {})} className="flex flex-col gap-5 rounded-ds-lg border border-border-default bg-bg-surface p-5" data-policy-form>
      <h2 className="t-h3 text-text-primary">Policy settings</h2>
      {st?.error && <Alert tone="error" title="Not saved">{st.error}</Alert>}
      {st?.done && <Alert tone="success" title="Saved">{st.done}</Alert>}
      <div className="grid gap-4 md:grid-cols-2">
        <div className={f + " md:col-span-2"}><label htmlFor="fw-title" className="t-label-m">Title</label><input id="fw-title" name="title" defaultValue={v?.title ?? init?.title ?? ""} maxLength={120} className={inputClass(false)} placeholder="As named in BECCI's decision" /></div>
        <div className={f}><label htmlFor="fw-mode" className="t-label-m">What is waived</label>
          <select id="fw-mode" name="mode" value={mode} onChange={(e) => setMode(e.target.value)} className={inputClass(false)}>{Object.entries(modes).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
        {mode !== "full" && <div className={f}><label htmlFor="fw-value" className="t-label-m">{mode === "percent" ? "Percentage (1–100)" : "Amount (₹)"}</label><input id="fw-value" name="value" inputMode="numeric" defaultValue={v?.value ?? (init?.mode === mode ? String(init.value) : "")} className={inputClass(false)} /></div>}
        <fieldset className="flex flex-col gap-2 md:col-span-2"><legend className="t-label-m mb-1">Categories covered</legend>
          {categories.length ? categories.map((c) => (
            <label key={c.id} className="t-body-m flex items-center gap-3"><input type="checkbox" name="categories" value={c.id} defaultChecked={cats.includes(c.id)} className="size-5" />{c.name}<span className="t-caption text-text-secondary">{c.fee ? `joining fee ₹${c.fee.toLocaleString("en-IN")}` : "no fee set"}</span></label>
          )) : <p className="t-body-s text-text-secondary">No membership categories yet. Add them under Categories &amp; access.</p>}
        </fieldset>
        <div className={f}><label htmlFor="fw-from" className="t-label-m">Applications submitted from (optional)</label><DateInput id="fw-from" name="windowFrom" defaultValue={v?.windowFrom ?? init?.windowFrom ?? ""} className={inputClass(false)} /></div>
        <div className={f}><label htmlFor="fw-to" className="t-label-m">Applications submitted until (optional)</label><DateInput id="fw-to" name="windowTo" defaultValue={v?.windowTo ?? init?.windowTo ?? ""} className={inputClass(false)} /></div>
        <div className={f}><label htmlFor="fw-cap" className="t-label-m">Most waivers under this version (optional)</label><input id="fw-cap" name="cap" inputMode="numeric" defaultValue={v?.cap ?? (init?.cap != null ? String(init.cap) : "")} className={inputClass(false)} /></div>
        <div />
        <div className={f}><label htmlFor="fw-ref" className="t-label-m">BECCI approval reference</label><input id="fw-ref" name="approvalRef" defaultValue={v?.approvalRef ?? init?.approvalRef ?? ""} className={inputClass(false)} placeholder="Resolution or letter number" /></div>
        <div className={f}><label htmlFor="fw-on" className="t-label-m">Approved on</label><DateInput id="fw-on" name="approvedOn" defaultValue={v?.approvedOn ?? init?.approvedOn ?? ""} className={inputClass(false)} /></div>
        <div className={f + " md:col-span-2"}><label htmlFor="fw-note" className="t-label-m">Note (optional)</label><input id="fw-note" name="note" defaultValue={v?.note ?? init?.note ?? ""} maxLength={500} className={inputClass(false)} /></div>
      </div>
      <label className="t-body-m flex items-start gap-3 rounded-ds-md border border-border-default p-3"><input type="checkbox" name="enabled" defaultChecked={v ? v.enabled === "1" : !!init?.enabled} className="mt-1 size-5" /><span><span className="t-label-m block">Switch the waiver on</span><span className="t-caption text-text-secondary">Applies once to each eligible member&apos;s joining fee when an officer activates the membership. Needs the approval reference and date.</span></span></label>
      <div><Button disabled={pending}>{pending ? "Saving…" : "Save as a new version"}</Button></div>
    </form>
  );
}
