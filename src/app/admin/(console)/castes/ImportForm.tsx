"use client";
// Upload of an official community list. "Check file" shows what would change; "Import" writes it with its source.
import { useActionState } from "react";
import { Button, inputClass } from "@/design/ui";
import { importDataset } from "./actions";
import type { ImportResult } from "@/lib/community-dataset";
import { DateInput } from "@/design/DateInput";

export function ImportForm() {
  const [st, act, pending] = useActionState(importDataset, null as ImportResult | null);
  const f = "flex flex-col gap-1.5";
  const v = st?.values ?? {};
  return (
    <form action={act} className="mt-6 grid gap-4 rounded-ds-lg border border-border-default bg-bg-surface p-5 sm:grid-cols-2" data-import-form>
      <h2 className="t-h3 text-text-primary sm:col-span-2">Import an official list</h2>
      <p className="t-body-s text-text-secondary sm:col-span-2">Download the state-wise Central List from the official NCBC website (ncbc.nic.in) or the state government notification, save the table as CSV with the header <code>state,entry_no,name,aliases</code> (state as TG or AP), then check and import it. Rows missing from the file are reported, never deleted.</p>
      <div className={f}><label htmlFor="ds-title" className="t-label-m">List title (as printed)</label><input id="ds-title" name="title" defaultValue={v.title} required className={inputClass(false)} /></div>
      <div className={f}><label htmlFor="ds-url" className="t-label-m">Official source address</label><input id="ds-url" name="sourceUrl" defaultValue={v.sourceUrl} type="url" required placeholder="https://ncbc.nic.in/…" className={inputClass(false)} /></div>
      <div className={f}><label htmlFor="ds-date" className="t-label-m">Publication or notification date</label><DateInput id="ds-date" name="publishedOn" defaultValue={v.publishedOn} required className={inputClass(false)} /></div>
      <div className={f}><label htmlFor="ds-version" className="t-label-m">Notification number or version</label><input id="ds-version" name="version" defaultValue={v.version} required className={inputClass(false)} /></div>
      <div className={f + " sm:col-span-2"}><label htmlFor="ds-file" className="t-label-m">CSV file {st && <span className="t-caption text-text-secondary">· choose it again for each check or import</span>}</label><input id="ds-file" name="file" type="file" accept=".csv,text/csv" required className="t-body-m" /></div>
      <div className="flex flex-wrap gap-3 sm:col-span-2">
        <Button type="submit" name="mode" value="check" variant="secondary" disabled={pending}>{pending ? "Working…" : "Check file"}</Button>
        <Button type="submit" name="mode" value="import" disabled={pending}>Import</Button>
      </div>
      {st && (
        <div role="status" className="t-body-s sm:col-span-2" data-import-result>
          {st.error ? <p className="text-status-error">{st.error}</p> : (
            <p className="text-text-primary">{st.dryRun ? "Check only — nothing saved. " : "Imported. "}{st.rows} row(s): {st.created} new, {st.updated} updated. {st.missing} existing Central OBC row(s) are not in this file and were left unchanged for review.</p>
          )}
          {!!st.skipped?.length && <details className="mt-2"><summary className="cursor-pointer">{st.skipped.length} line(s) skipped</summary><ul className="mt-1 list-disc pl-5">{st.skipped.slice(0, 50).map((s) => <li key={s.line}>Line {s.line}: {s.why}</li>)}</ul></details>}
        </div>
      )}
    </form>
  );
}
