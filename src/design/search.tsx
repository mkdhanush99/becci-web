"use client";
// Global search dialog (⌘K / Ctrl+K). Results come from /api/search, which applies each page's own visibility rules.
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon, cx } from "./ui";
import type { IconName } from "./icon-data";

type Hit = { group: string; id: string; title: string; sub: string; href: string };
const GROUPS: { id: string; label: string; icon: IconName }[] = [
  { id: "members", label: "Members", icon: "user" },
  { id: "businesses", label: "Businesses", icon: "building" },
  { id: "referrals", label: "Your referrals", icon: "share" },
  { id: "requirements", label: "Requirements", icon: "search" },
  { id: "opportunities", label: "Opportunities", icon: "briefcase" },
  { id: "invoices", label: "Your invoices", icon: "file-text" },
  { id: "events", label: "Events", icon: "calendar" },
];

export function GlobalSearch({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [state, setState] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [cursor, setCursor] = useState(0);

  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    input.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") closeRef.current(); };
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("keydown", esc); prev?.focus(); };
  }, [open]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setHits([]); setState("idle"); return; }
    const ctl = new AbortController();
    setState("loading");
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/search?q=${encodeURIComponent(term)}`, { signal: ctl.signal, cache: "no-store" });
        if (!r.ok) throw new Error(String(r.status));
        const j = (await r.json()) as { hits: Hit[] };
        setHits(j.hits); setCursor(0); setState("done");
      } catch (e) {
        if ((e as Error).name !== "AbortError") setState("error");
      }
    }, 220);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [q]);

  if (!open) return null;
  const ordered = GROUPS.flatMap((g) => hits.filter((h) => h.group === g.id));
  const go = (h: Hit) => { onClose(); setQ(""); router.push(h.href); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setCursor((c) => Math.min(ordered.length - 1, c + 1)); }
    if (e.key === "ArrowUp") { e.preventDefault(); setCursor((c) => Math.max(0, c - 1)); }
    if (e.key === "Enter" && ordered[cursor]) { e.preventDefault(); go(ordered[cursor]); }
  };
  const active = ordered[cursor];

  const panel = (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-bg-inverse/50 md:pt-[12vh]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Search the member portal"
        className="elev-overlay flex h-[100dvh] w-full flex-col overflow-hidden bg-bg-surface md:h-auto md:max-h-[72vh] md:w-[640px] md:rounded-ds-lg animate-[ds-rise_160ms_ease-out]">
        <div className="flex items-center gap-3 border-b border-border-default px-4">
          <Icon name="search" size={20} className="shrink-0 text-text-secondary" />
          <input ref={input} type="text" inputMode="search" enterKeyHint="search" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} maxLength={60}
            placeholder="Search members, businesses, referrals, invoices…" aria-label="Search"
            role="combobox" aria-expanded={ordered.length > 0} aria-controls="gs-results" aria-activedescendant={active ? `gs-${active.group}-${active.id}` : undefined} aria-autocomplete="list"
            className="t-body-m h-14 min-w-0 flex-1 bg-transparent text-text-primary placeholder:text-text-tertiary focus:outline-none" />
          <button type="button" onClick={onClose} className="t-label-s flex h-9 items-center rounded-ds-md px-2 text-text-secondary hover:bg-bg-subtle">
            <span className="hidden md:inline">Esc</span><Icon name="x" size={20} className="md:hidden" /><span className="sr-only md:hidden">Close search</span>
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-2" aria-live="polite">
          {state === "idle" && <p className="t-body-s px-3 py-6 text-center text-text-secondary">Type at least two letters. Results only include records you can already open.</p>}
          {state === "loading" && ordered.length === 0 && <p className="t-body-s px-3 py-6 text-center text-text-secondary" role="status">Searching…</p>}
          {state === "error" && <p className="t-body-s px-3 py-6 text-center text-status-error" role="alert">Search is unavailable right now. Try again in a moment.</p>}
          {state === "done" && ordered.length === 0 && <p className="t-body-s px-3 py-6 text-center text-text-secondary" role="status">No results for “{q.trim()}”.</p>}
          {ordered.length > 0 && (
            <ul id="gs-results" role="listbox" aria-label="Search results" className="flex flex-col gap-1">
              {GROUPS.filter((g) => ordered.some((h) => h.group === g.id)).map((g) => (
                <li key={g.id} role="presentation" className="flex flex-col">
                  <p className="t-overline px-3 pb-1 pt-3 text-text-tertiary" role="presentation">{g.label}</p>
                  <ul role="group" aria-label={g.label} className="flex flex-col">
                    {ordered.filter((h) => h.group === g.id).map((h) => {
                      const i = ordered.indexOf(h);
                      return (
                        <li key={`${h.group}-${h.id}`} id={`gs-${h.group}-${h.id}`} role="option" aria-selected={i === cursor}
                          onMouseEnter={() => setCursor(i)} onClick={() => go(h)}
                          className={cx("flex min-h-12 cursor-pointer items-center gap-3 rounded-ds-md px-3 py-2", i === cursor ? "bg-bg-accent-soft" : "hover:bg-bg-subtle")}>
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-ds-sm bg-bg-subtle text-text-secondary"><Icon name={g.icon} size={16} /></span>
                          <span className="flex min-w-0 flex-1 flex-col"><span className="t-label-m truncate text-text-primary">{h.title}</span><span className="t-caption truncate text-text-secondary">{h.sub}</span></span>
                          {i === cursor && <Icon name="chevron-right" size={16} className="shrink-0 text-text-accent" />}
                        </li>
                      );
                    })}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </div>
        <p className="t-caption hidden border-t border-border-subtle px-4 py-2 text-text-tertiary md:block">↑ ↓ to move · Enter to open · Esc to close</p>
      </div>
    </div>
  );
  return createPortal(panel, document.querySelector(".bdp") ?? document.body);
}
