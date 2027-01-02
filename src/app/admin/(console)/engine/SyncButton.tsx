"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/design/ui";
import { startSync } from "./actions";

export function SyncButton() {
  const [busy, start] = useTransition();
  const [msg, setMsg] = useState("");
  const router = useRouter();
  return (
    <div className="flex flex-col items-start gap-1 md:items-end">
      <Button type="button" iconLeft="refresh" disabled={busy} onClick={() => start(async () => { const r = await startSync(); setMsg("error" in r ? r.error ?? "" : "Sync started. It takes a few minutes; refresh the sync log to follow it."); router.refresh(); })}>Sync now</Button>
      {msg && <p className="t-caption max-w-[320px] text-text-secondary" role="status">{msg}</p>}
    </div>
  );
}
