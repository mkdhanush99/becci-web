"use client";
import { useActionState, useEffect, useMemo, useState } from "react";
import { Alert, Button, FieldShell, Icon, SelectField, TextField, inputClass, cx } from "@/design/ui";
import { UploadTile } from "@/design/interactive";
import { INDIAN_STATES } from "@/lib/regform";
import { saveCommunity } from "./actions";

const STATE_CODE: Record<string, string> = { Telangana: "TG", "Andhra Pradesh": "AP" };

export function CommunityForm({ state: initialState, saved, hasCertificate }: { state: string; saved: { id: string; name: string; other: string }; hasCertificate: boolean }) {
  const [err, act, pending] = useActionState(saveCommunity, null);
  const [state, setState] = useState(initialState);
  const [pick, setPick] = useState(saved);
  const [q, setQ] = useState(saved.id === "other" ? "" : saved.name);
  const [rows, setRows] = useState<{ id: number; name: string; badge: string }[]>([]);
  const [open, setOpen] = useState(false);
  const [doc, setDoc] = useState("");
  const code = STATE_CODE[state];
  useEffect(() => {
    if (!open || q.trim().length < 3 || !code) { setRows([]); return; }
    const t = setTimeout(() => fetch(`/api/communities?state=${code}&q=${encodeURIComponent(q)}`).then((r) => r.json()).then(setRows).catch(() => setRows([])), 200);
    return () => clearTimeout(t);
  }, [q, code, open]);
  const results = useMemo(() => rows.slice(0, 6), [rows]);
  const done = !!saved.id && hasCertificate;

  return (
    <form action={act} className="flex flex-col gap-4" data-community-form>
      {err && <Alert tone="error" title="Check this">{err}</Alert>}
      {done && <p className="t-body-s text-text-secondary">{saved.id === "other" ? saved.other : saved.name} · certificate uploaded. Declared, never shown on your Passport.</p>}
      <SelectField id="state" name="state" label="State" placeholder="Select state" options={INDIAN_STATES} value={state} onChange={(e) => { setState(e.target.value); setPick({ id: "", name: "", other: "" }); setQ(""); }} />
      <input type="hidden" name="communityId" value={pick.id} />
      <input type="hidden" name="communityName" value={pick.name} />
      <input type="hidden" name="communityDoc" value={doc} />
      <div className="flex flex-col gap-2">
        <FieldShell id="community" label="Community" hint={pick.id && pick.id !== "other" ? undefined : code ? "Type to search. Not listed? Choose Others." : "Choose Others and type your community."}>
          <div className={cx(inputClass(), "flex items-center gap-2 focus-within:border-2 focus-within:border-border-focus focus-within:px-[15px]")}>
            <Icon name="search" size={20} className="text-text-tertiary" />
            <input id="community" role="combobox" aria-expanded={open && q.length >= 3} aria-controls="community-results" autoComplete="off" disabled={!state}
              placeholder={state ? "Search communities…" : "Choose your state first"} value={q}
              onChange={(e) => { setQ(e.target.value); setOpen(true); if (pick.id) setPick({ id: "", name: "", other: "" }); }} onFocus={() => setOpen(true)} className="flex-1 bg-transparent outline-none placeholder:text-text-tertiary" />
            {pick.id && pick.id !== "other" && <Icon name="check-circle" size={20} className="text-status-success" />}
          </div>
        </FieldShell>
        {open && state && (q.trim().length >= 3 || !code) && !pick.id && (
          <ul id="community-results" role="listbox" className="elev-overlay flex flex-col rounded-ds-lg border border-border-default bg-bg-surface py-2">
            {results.map((r) => (
              <li key={r.id} role="option" aria-selected={false}>
                <button type="button" onClick={() => { setPick({ id: String(r.id), name: r.name, other: "" }); setQ(r.name); setOpen(false); }} className="ds-motion flex w-full flex-col px-4 py-3 text-left hover:bg-bg-subtle">
                  <span className="t-body-m text-text-primary">{r.name}</span><span className="t-caption text-text-secondary">{r.badge}</span>
                </button>
              </li>
            ))}
            <li role="option" aria-selected={false}>
              <button type="button" onClick={() => { setPick({ id: "other", name: "Others", other: "" }); setOpen(false); }} className="ds-motion flex w-full px-4 py-3 text-left hover:bg-bg-subtle"><span className="t-body-m text-text-primary">Others — type your community</span></button>
            </li>
          </ul>
        )}
        {pick.id === "other" && <TextField id="communityOther" name="communityOther" label="Your community, as declared" value={pick.other} onChange={(e) => setPick({ ...pick, other: e.target.value })} />}
      </div>
      <div className="flex flex-col gap-2">
        <span className="t-label-m text-text-primary">Community certificate {hasCertificate && <span className="t-caption text-status-success">· uploaded</span>}</span>
        <UploadTile label={doc ? "Uploaded — tap to replace" : hasCertificate ? "Replace certificate" : "Upload certificate"} purpose="community_certificate" name="communityDocFile" onUploaded={setDoc} />
      </div>
      <Button type="submit" variant="secondary" disabled={pending} className="self-start">{pending ? "Saving…" : done ? "Update" : "Save"}</Button>
    </form>
  );
}
