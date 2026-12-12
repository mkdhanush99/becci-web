"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/design/ui";
import { Checkbox } from "@/design/interactive";
import { deleteSearch, saveSearch } from "./actions";

export function SaveSearch({ query, suggested }: { query: string; suggested: string }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(suggested);
  const [notify, setNotify] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, start] = useTransition();
  const router = useRouter();
  if (!open) return <Button type="button" variant="secondary" iconLeft="star" className="!min-h-10" onClick={() => { setOpen(true); setMsg(""); }}>Save this search</Button>;
  return (
    <form className="flex flex-wrap items-end gap-3 rounded-ds-md border border-border-default bg-bg-surface p-3" data-save-search
      onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await saveSearch(name, query, notify); if ("error" in r) setMsg(r.error ?? ""); else { setOpen(false); setMsg("Search saved. Find it under Saved."); router.refresh(); } }); }}>
      <label className="flex min-w-[200px] flex-1 flex-col gap-1"><span className="t-label-s text-text-secondary">Name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required className="t-body-m h-10 rounded-ds-md border border-border-strong bg-bg-surface px-3 outline-none focus:border-2 focus:border-border-focus" />
      </label>
      <Checkbox label="Notify me about new matches" checked={notify} onChange={setNotify} />
      <Button type="submit" className="!min-h-10" disabled={busy}>Save</Button>
      <Button type="button" variant="ghost" className="!min-h-10" onClick={() => setOpen(false)}>Cancel</Button>
      {msg && <p className="t-body-s w-full text-status-error" role="alert">{msg}</p>}
    </form>
  );
}

export function DeleteSearch({ id }: { id: number }) {
  const [busy, start] = useTransition();
  const router = useRouter();
  return <button type="button" disabled={busy} className="t-label-m min-h-10 text-text-secondary hover:text-status-error hover:underline" onClick={() => start(async () => { await deleteSearch(id); router.refresh(); })}>Remove</button>;
}
