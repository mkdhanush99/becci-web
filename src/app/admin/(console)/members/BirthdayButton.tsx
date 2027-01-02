"use client";
import { useState, useTransition } from "react";
import { Button } from "@/design/ui";
import { sendBirthdayGreetings } from "./birthday-actions";

export function BirthdayButton({ today }: { today: number }) {
  const [busy, start] = useTransition();
  const [msg, setMsg] = useState("");
  return (
    <div className="flex flex-col items-start gap-1" data-birthdays={today}>
      <Button type="button" variant="secondary" iconLeft="award" disabled={busy || today === 0}
        onClick={() => start(async () => { const r = await sendBirthdayGreetings(); setMsg(r.notified ? `Greeted ${r.notified} member${r.notified === 1 ? "" : "s"} · ${r.emailed} email${r.emailed === 1 ? "" : "s"} sent${r.skipped ? ` · ${r.skipped} already greeted` : ""}.` : r.skipped ? "Everyone with a birthday today has already been greeted." : "No birthdays today."); })}>
        {today ? `Send birthday greetings (${today} today)` : "No birthdays today"}
      </Button>
      {msg && <p className="t-caption text-text-secondary" role="status">{msg}</p>}
    </div>
  );
}
