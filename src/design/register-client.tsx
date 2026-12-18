"use client";
// The Chamber Register — interactive pieces: the filter bar (search + chips that apply instantly),
// pending-link feedback for navigation, and the flash-once confirmation highlight.
import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Icon, cx } from "./ui";

/** Shown inside a <Link>: a fine sapphire bar while that link's route is loading. */
export function LinkPending() {
  const { pending } = useLinkStatus();
  return pending ? <span aria-hidden className="reg-pending" data-link-pending /> : null;
}

export type FilterDef = { name: string; label: string; value: string; options: [string, string][] };
type SearchDef = { name?: string; value: string; placeholder: string; label: string };

/** List filters that apply as they change. Search applies on Enter or after a pause; each chip opens a short list.
 *  Active filters read as "State: Telangana" and can be removed with ×. Results dim while the new list loads.
 *  Without JavaScript the search still submits as a normal GET form. */
export function FilterView({ base, preserve = {}, search, filters, summary, children, label = "Filter the list" }: { base: string; preserve?: Record<string, string>; search?: SearchDef; filters: FilterDef[]; summary?: ReactNode; children: ReactNode; label?: string }) {
  const router = useRouter();
  // Pending is tracked by hand: a router.replace wrapped in our own startTransition could sit uncommitted until an
  // unrelated re-render (seen with chip picks and the typing pause). It clears when the URL's query actually changes.
  const sp = useSearchParams();
  const current = sp.toString();
  const norm = (x: string) => { const u = new URLSearchParams(x); u.sort(); return u.toString(); };
  const [pending, setPending] = useState(false);
  useEffect(() => setPending(false), [current]);
  // Never leave the list dimmed if a request fails: the dim lifts after a few seconds regardless.
  useEffect(() => { if (!pending) return; const t = setTimeout(() => setPending(false), 6000); return () => clearTimeout(t); }, [pending]);
  const [q, setQ] = useState(search?.value ?? "");
  const vals = useMemo(() => Object.fromEntries(filters.map((f) => [f.name, f.value])), [filters]);
  // The URL echoing back what this box sent must not overwrite text typed since; other URL changes (back button) do sync.
  const sent = useRef<string | null>(null);
  useEffect(() => { const v = search?.value ?? ""; if (v !== sent.current) setQ(v); sent.current = null; }, [search?.value]);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const go = (patch: Record<string, string>) => {
    const p = new URLSearchParams(preserve);
    const next = { ...vals, ...(search ? { [search.name ?? "q"]: q.trim() } : {}), ...patch };
    for (const [k, v] of Object.entries(next)) if (v) p.set(k, v);
    const qs = p.toString();
    clearTimeout(timer.current);
    if (norm(qs) === norm(current)) return;
    if (search) { const k = search.name ?? "q", nq = p.get(k) ?? ""; if (nq !== (sp.get(k) ?? "")) sent.current = nq; }
    setPending(true);
    router.replace(qs ? `${base}?${qs}` : base, { scroll: false });
  };
  // Typing applies after a short pause (350ms); Enter, chips, × and Clear all apply at once.
  const typed = useRef(false);
  useEffect(() => {
    if (!search || !typed.current) return;
    timer.current = setTimeout(() => go({}), 350);
    return () => clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);
  const anyActive = filters.some((f) => f.value) || !!(search?.value);
  return (
    <div className="flex flex-col gap-3" data-filter-view>
      <form role="search" aria-label={label} action={base} method="get" onSubmit={(e) => { e.preventDefault(); typed.current = false; go({}); }}
        className="flex flex-wrap items-center gap-2">
        {Object.entries(preserve).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
        {filters.filter((f) => f.value).map((f) => <input key={f.name} type="hidden" name={f.name} value={f.value} />)}
        {search && (
          <label className="relative min-w-0 flex-[1_1_240px] sm:max-w-[360px]">
            <span className="sr-only">{search.label}</span>
            <Icon name="search" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
            <input name={search.name ?? "q"} value={q} onChange={(e) => { typed.current = true; setQ(e.target.value); }} placeholder={search.placeholder} autoComplete="off" enterKeyHint="search"
              className="t-body-m h-10 w-full rounded-[6px] border border-border-strong bg-bg-surface pl-9 pr-9 text-text-primary outline-none placeholder:text-text-secondary focus:border-border-focus focus:shadow-[0_0_0_1px_var(--color-border-focus)] max-lg:h-11" />
            {q && <button type="button" onClick={() => { typed.current = false; setQ(""); go({ [search.name ?? "q"]: "" }); }} aria-label="Clear search" className="absolute right-1 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-[6px] text-text-secondary hover:bg-bg-subtle"><Icon name="x" size={16} /></button>}
          </label>
        )}
        {filters.map((f) => <FilterChip key={f.name} def={f} onPick={(v) => go({ [f.name]: v })} />)}
        {anyActive && <button type="button" onClick={() => { typed.current = false; setQ(""); go(Object.fromEntries([...filters.map((f) => [f.name, ""]), ...(search ? [[search.name ?? "q", ""]] : [])])); }} className="t-label-m min-h-10 rounded-[6px] px-2 text-text-accent hover:underline max-lg:min-h-11">Clear all</button>}
        <noscript><button className="t-label-m h-10 rounded-[6px] border border-border-default px-3">Search</button></noscript>
      </form>
      <div aria-busy={pending || undefined} className={cx("flex flex-col gap-3 transition-opacity duration-100", pending && "opacity-60")} data-filter-results>
        {summary && <p className="t-body-s text-text-secondary" role="status" aria-live="polite">{pending ? "Updating…" : summary}</p>}
        {children}
      </div>
    </div>
  );
}

function FilterChip({ def, onPick }: { def: FilterDef; onPick: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const [find, setFind] = useState("");
  const [hi, setHi] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const id = useId();
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  const current = def.options.find(([v]) => v === def.value)?.[1];
  const opts: [string, string][] = [["", `Any ${def.label.toLowerCase()}`], ...def.options.filter(([, l]) => !find || l.toLowerCase().includes(find.toLowerCase()))];
  useEffect(() => {
    if (!open) return;
    setFind(""); setHi(Math.max(0, opts.findIndex(([v]) => v === def.value)));
    const off = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", off);
    return () => document.removeEventListener("mousedown", off);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => { if (open) wrap.current?.querySelector<HTMLElement>(`[data-hi="true"]`)?.scrollIntoView({ block: "nearest" }); }, [hi, open]);
  const pick = (v: string) => { setOpen(false); btn.current?.focus(); if (v !== def.value) onPick(v); };
  const key = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") { e.preventDefault(); setOpen(false); btn.current?.focus(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(opts.length - 1, h + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(0, h - 1)); }
    else if (e.key === "Enter") { e.preventDefault(); if (opts[hi]) pick(opts[hi][0]); }
  };
  const searchable = def.options.length > 8;
  return (
    <div ref={wrap} className="relative" data-filter={def.name}>
      <div className={cx("flex h-10 items-center rounded-full border text-[14px] max-lg:h-11", def.value ? "border-text-accent bg-bg-accent-soft text-text-accent" : "border-border-default bg-bg-surface text-text-primary hover:border-border-strong")}>
        <button ref={btn} type="button" onClick={() => setOpen((o) => !o)} onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); } }}
          aria-haspopup="listbox" aria-expanded={open} aria-controls={`${id}-list`}
          className={cx("flex h-full items-center gap-1.5 rounded-full pl-3.5 font-medium", def.value ? "pr-1" : "pr-3")}>
          {def.value ? <><span className="max-w-[16ch] truncate">{def.label}: {current ?? def.value}</span></> : <>{def.label}<Icon name="chevron-down" size={14} className={cx("transition-transform duration-150", open && "rotate-180")} /></>}
        </button>
        {def.value && <button type="button" onClick={() => onPick("")} aria-label={`Remove ${def.label} filter`} className="mr-1 flex size-7 items-center justify-center rounded-full hover:bg-white/70"><Icon name="x" size={14} /></button>}
      </div>
      {open && (
        <>
          <div className="fixed inset-0 z-40 bg-bg-inverse/40 sm:hidden" aria-hidden onMouseDown={() => setOpen(false)} />
          <div className="elev-overlay reg-pop fixed inset-x-0 bottom-0 z-50 flex max-h-[72dvh] flex-col rounded-t-[12px] border border-border-default bg-bg-surface pb-[env(safe-area-inset-bottom)] sm:absolute sm:inset-x-auto sm:bottom-auto sm:left-0 sm:top-full sm:mt-1.5 sm:max-h-[340px] sm:w-72 sm:rounded-[10px]" onKeyDown={key}>
            <p className="t-label-m border-b border-border-subtle px-4 py-3 text-text-primary sm:hidden">{def.label}</p>
            {searchable && <div className="border-b border-border-subtle p-2"><input autoFocus value={find} onChange={(e) => { setFind(e.target.value); setHi(0); }} placeholder={`Find a ${def.label.toLowerCase()}`} aria-label={`Find a ${def.label.toLowerCase()}`} aria-controls={`${id}-list`} className="t-body-s h-9 w-full rounded-[6px] border border-border-default px-3 outline-none focus:border-border-focus" /></div>}
            <ul id={`${id}-list`} role="listbox" aria-label={def.label} tabIndex={searchable ? undefined : 0} ref={(el) => { if (el && !searchable) el.focus(); }} aria-activedescendant={`${id}-o${hi}`} className="min-h-0 flex-1 overflow-y-auto p-1.5 outline-none">
              {opts.map(([v, l], i) => (
                <li key={v || "any"} id={`${id}-o${i}`} role="option" aria-selected={v === def.value} data-hi={i === hi} onMouseEnter={() => setHi(i)} onClick={() => pick(v)}
                  className={cx("t-body-s flex min-h-10 cursor-pointer items-center gap-2 rounded-[6px] px-3", i === hi && "bg-bg-subtle", v === def.value ? "font-medium text-text-accent" : "text-text-primary", !v && "text-text-secondary")}>
                  <span className="flex-1">{l}</span>{v === def.value && <Icon name="check" size={16} />}
                </li>
              ))}
              {opts.length === 1 && <li className="t-body-s px-3 py-3 text-text-secondary">No {def.label.toLowerCase()} matches “{find}”.</li>}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}

/** A link styled as a row/button that shows its own pending bar while the next page loads. */
export function PendingLink({ href, className, children, ...p }: { href: string; className?: string; children: ReactNode } & Record<string, unknown>) {
  return <Link href={href} className={cx("relative", className)} {...p}>{children}<LinkPending /></Link>;
}

/** A list row that is a real link (new tab, phones and keyboards go to the page), and on a desktop click
 *  opens a preview drawer instead, so the list keeps its place. The drawer's main action opens the full page. */
export function PreviewRow({ href, title, description, preview, footer, className, children, ...p }: { href: string; title: ReactNode; description?: ReactNode; preview: ReactNode; footer: ReactNode; className?: string; children: ReactNode } & Record<string, unknown>) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  const id = useId();
  return (
    <>
      <Link href={href} className={cx("relative", className)} aria-haspopup="dialog" {...p}
        onClick={(e) => {
          if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          if (!window.matchMedia("(min-width: 1024px)").matches) return;
          e.preventDefault(); setOpen(true);
        }}>
        {children}<LinkPending />
      </Link>
      {open && <PreviewDrawer title={title} description={description} labelId={`${id}-t`} onClose={() => setOpen(false)} footer={footer}>{preview}</PreviewDrawer>}
    </>
  );
}

function PreviewDrawer({ title, description, labelId, onClose, footer, children }: { title: ReactNode; description?: ReactNode; labelId: string; onClose: () => void; footer: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus({ preventScroll: true });
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") close.current(); };
    document.addEventListener("keydown", k);
    const o = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", k); document.body.style.overflow = o; prev?.focus({ preventScroll: true }); };
  }, []);
  // Tab stays inside the drawer.
  const trap = (e: React.KeyboardEvent) => {
    if (e.key !== "Tab" || !ref.current) return;
    const f = [...ref.current.querySelectorAll<HTMLElement>("a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex='-1'])")];
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  return (
    <div className="reg-fade fixed inset-0 z-50 flex justify-end bg-bg-inverse/40" onMouseDown={(e) => e.target === e.currentTarget && onClose()} data-preview-backdrop>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={labelId} onKeyDown={trap}
        className="elev-overlay reg-drawer flex h-dvh w-[min(520px,calc(100vw-48px))] flex-col border-l border-border-default bg-bg-surface outline-none" data-preview>
        <header className="flex shrink-0 items-start gap-3 border-b border-border-default px-7 py-5">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            {description && <div className="t-label-s text-text-accent">{description}</div>}
            <h2 id={labelId} className="reg-serif text-[22px] leading-7 text-text-primary">{title}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close preview" className="-mr-2 flex size-10 shrink-0 items-center justify-center rounded-[6px] text-text-secondary hover:bg-bg-subtle"><Icon name="x" size={20} /></button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-7 py-5">{children}</div>
        <footer className="flex shrink-0 flex-wrap items-center gap-3 border-t border-border-default px-7 py-4">{footer}</footer>
      </div>
    </div>
  );
}
