"use client";
// Save an Engine record. Uses the same server action as the website; the filled state shows only after the server answers.
import { useState, useTransition } from "react";
import { Bookmark } from "lucide-react";
import { toggleSave } from "@/app/(member)/discover/actions";

export function SaveToggle({ id, saved, title }: { id: string; saved: boolean; title: string }) {
  const [on, setOn] = useState(saved);
  const [busy, start] = useTransition();
  return (
    <button type="button" className="iconbtn press -mr-2 shrink-0" aria-pressed={on} disabled={busy} data-save={id}
      aria-label={on ? `Saved: ${title}. Remove from saved` : `Save ${title}`}
      onClick={() => start(async () => {
        const r = (await toggleSave(id)) as { saved?: boolean } | undefined;
        if (r && typeof r.saved === "boolean") { setOn(r.saved); if (r.saved && "vibrate" in navigator) navigator.vibrate(8); }
      })}>
      <Bookmark size={22} strokeWidth={1.75} className={on ? "fill-[#C6A15B] text-[#A9874C]" : "text-[#5E6878]"} aria-hidden />
    </button>
  );
}
