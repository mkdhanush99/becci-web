"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/design/ui";
import { Toast } from "@/design/interactive";
import { markOpportunityApplied, toggleSavedOpportunity } from "../actions";

export function OpportunityDetailActions({ id, title, link, initialSaved }: { id: string; title: string; link: string; initialSaved: boolean }) {
  const router = useRouter();
  const [saved, setSaved] = useState(initialSaved);
  const [toast, setToast] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <div className="flex flex-wrap items-center gap-3">
      <a href={link} target="_blank" rel="noreferrer"
        onClick={() => start(async () => { await markOpportunityApplied(id, title); setToast("Recorded in your opportunity activity"); })}
        className="ds-motion t-label-m inline-flex min-h-12 items-center justify-center gap-2 rounded-ds-md bg-action-primary px-6 py-3 text-text-on-inverse hover:bg-action-primary-hover">
        Apply on official portal ↗
      </a>
      <Button type="button" variant="secondary" disabled={pending} onClick={() => start(async () => {
        const r = await toggleSavedOpportunity(id, title);
        if ("saved" in r) setSaved(!!r.saved);
        setToast(r && "saved" in r && r.saved ? "Saved to your opportunities" : "Removed from saved");
        router.refresh();
      })}>
        {saved ? "Saved" : "Save opportunity"}
      </Button>
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}
