"use client";
// Interactive pieces of the Figma design system (Checkbox, Radio, Toggle, Chip, Role card, Visibility menu,
// Dialog, Sheet, Toast, Tab, OTP input, Upload tile). Native inputs underneath for accessibility.
import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Toaster as SonnerToaster, toast } from "sonner";
import { Icon, VIS, VisibilityPill, cx, type Vis } from "./ui";
import type { IconName } from "./icon-data";

/* Checkbox — State=Off|On|Disabled; 44px row */
export function Checkbox({ name, label, defaultChecked, checked, onChange, disabled, required, value = "on" }: { name?: string; label: ReactNode; defaultChecked?: boolean; checked?: boolean; onChange?: (v: boolean) => void; disabled?: boolean; required?: boolean; value?: string }) {
  return (
    <label className={cx("group flex min-h-11 cursor-pointer items-center gap-3", disabled && "cursor-not-allowed opacity-40")}>
      <input type="checkbox" name={name} value={value} className="peer sr-only" defaultChecked={defaultChecked} checked={checked} onChange={(e) => onChange?.(e.target.checked)} disabled={disabled} required={required} />
      <span className="ds-motion flex size-5 shrink-0 items-center justify-center rounded-ds-sm border-[1.5px] border-border-strong bg-bg-surface text-text-on-inverse peer-checked:border-action-primary peer-checked:bg-action-primary peer-focus-visible:shadow-[0_0_0_2px_#fff,0_0_0_4px_var(--color-border-focus)] [&>svg]:opacity-0 peer-checked:[&>svg]:opacity-100">
        <Icon name="check" size={16} />
      </span>
      <span className="t-body-m flex-1 text-text-primary">{label}</span>
    </label>
  );
}

/* Radio — State=Off|On */
export function Radio({ name, value, label, sub, defaultChecked, checked, onChange, required, card }: { name: string; value: string; label: ReactNode; sub?: ReactNode; defaultChecked?: boolean; checked?: boolean; onChange?: (v: string) => void; required?: boolean; card?: boolean }) {
  if (card) return (
    <label className="sel-card !min-h-[56px] !flex-row items-center !gap-3 !px-4 !py-3" data-selected={!!checked}>
      <input type="radio" name={name} value={value} className="sr-only" defaultChecked={defaultChecked} checked={checked} onChange={() => onChange?.(value)} required={required} />
      <span className="flex min-w-0 flex-1 flex-col"><span className="t-body-m-strong text-text-primary">{label}</span>{sub && <span className="t-body-s text-text-secondary">{sub}</span>}</span>
      <SelectionCheck />
    </label>
  );
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3">
      <input type="radio" name={name} value={value} className="peer sr-only" defaultChecked={defaultChecked} checked={checked} onChange={() => onChange?.(value)} required={required} />
      <span className="ds-motion flex size-5 shrink-0 items-center justify-center rounded-full border-[1.5px] border-border-strong bg-bg-surface peer-checked:border-action-primary peer-focus-visible:shadow-[0_0_0_2px_#fff,0_0_0_4px_var(--color-border-focus)] [&>span]:scale-0 peer-checked:[&>span]:scale-100">
        <span className="ds-motion size-2.5 rounded-full bg-action-primary" />
      </span>
      <span className="flex flex-1 flex-col"><span className="t-body-m text-text-primary">{label}</span>{sub && <span className="t-body-s text-text-secondary">{sub}</span>}</span>
    </label>
  );
}

/* Toggle — 40×24 track, border/strong off, action/primary on */
export function Toggle({ name, label, defaultChecked, checked, onChange }: { name?: string; label: ReactNode; defaultChecked?: boolean; checked?: boolean; onChange?: (v: boolean) => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3">
      <input type="checkbox" role="switch" name={name} className="peer sr-only" defaultChecked={defaultChecked} checked={checked} onChange={(e) => onChange?.(e.target.checked)} />
      <span className="ds-motion relative h-6 w-10 shrink-0 rounded-full bg-border-strong peer-checked:bg-action-primary peer-focus-visible:shadow-[0_0_0_2px_#fff,0_0_0_4px_var(--color-border-focus)] peer-checked:[&>span]:translate-x-4">
        <span className="ds-motion absolute left-[3px] top-[3px] size-[18px] rounded-full bg-white" />
      </span>
      <span className="t-body-m flex-1 text-text-primary">{label}</span>
    </label>
  );
}

/* Chip — Selected=Off|On (multi-select) */
export function Chip({ label, selected, onToggle, name, value }: { label: string; selected: boolean; onToggle: () => void; name?: string; value?: string }) {
  return (
    <button type="button" aria-pressed={selected} onClick={onToggle} data-selected={selected}
      className={cx("chip-ds ds-motion t-label-m inline-flex min-h-11 items-center gap-2 rounded-full px-4 py-2 active:scale-[0.98]",
        selected ? "border-[1.5px] border-signature-gold bg-[#FFFDF8] px-[15px] text-text-primary" : "border border-border-default bg-bg-surface text-text-primary hover:border-[#AAB8C8]")}>
      {selected && <span className="chip-check" aria-hidden><svg width="10" height="10" viewBox="0 0 12 12" fill="none"><path d="M2.4 6.3l2.3 2.3 4.9-5.2" stroke="#081A30" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg></span>}{label}
      {selected && name && <input type="hidden" name={name} value={value ?? label} />}
    </button>
  );
}
export function ChipGroup({ name, options, defaultValue = [], max, onChange }: { name: string; options: string[]; defaultValue?: string[]; max?: number; onChange?: (v: string[]) => void }) {
  const [sel, setSel] = useState<string[]>(defaultValue);
  const toggle = (o: string) => {
    const next = sel.includes(o) ? sel.filter((x) => x !== o) : max && sel.length >= max ? sel : [...sel, o];
    setSel(next); onChange?.(next);
  };
  return <div className="flex flex-wrap gap-2">{options.map((o) => <Chip key={o} label={o} selected={sel.includes(o)} onToggle={() => toggle(o)} name={name} />)}</div>;
}

/* Selection check — drawn tick, champagne gold when selected (animation in globals.css; still under reduced motion). */
export function SelectionCheck() {
  return (
    <span className="sel-check shrink-0" aria-hidden>
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M2.4 6.3l2.3 2.3 4.9-5.2" stroke="#081A30" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </span>
  );
}

/* Selection card — replaces dropdowns where a visual choice helps. Multi (checkbox) or single (radio).
   Whole card is the hit target (min 64px); keyboard: Tab to a card, Space/Enter toggles; arrows move inside a SelectionGroup. */
export function SelectionCard({ icon, title, description, selected, onToggle, multi = true, name, value, children, className, disabled }: {
  icon?: IconName; title: string; description?: string; selected: boolean; onToggle: () => void; multi?: boolean;
  name?: string; value?: string; children?: ReactNode; className?: string; disabled?: boolean;
}) {
  return (
    <div className={cx("sel-card", disabled && "pointer-events-none opacity-50", className)} data-selected={selected} data-sel-card>
      <button type="button" role={multi ? "checkbox" : "radio"} aria-checked={selected} disabled={disabled} onClick={onToggle}
        className="absolute inset-0 rounded-[16px]" aria-label={description ? `${title}: ${description}` : title} data-sel-button />
      <div className="pointer-events-none flex items-start gap-3">
        {icon && <span className="sel-icon shrink-0"><Icon name={icon} size={20} /></span>}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 pt-0.5">
          <span className="t-h4 text-text-primary">{title}</span>
          {description && <span className="t-body-s text-text-secondary">{description}</span>}
        </span>
        <SelectionCheck />
      </div>
      {children && <div className={cx("relative z-10 flex items-center gap-2", icon && "pl-[52px]")}>{children}</div>}
      {name && selected && <input type="hidden" name={name} value={value ?? title} />}
    </div>
  );
}

/* Group wrapper: labels the set and adds arrow-key movement between cards. */
export function SelectionGroup({ label, multi = true, children, className }: { label: string; multi?: boolean; children: ReactNode; className?: string }) {
  const onKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft"].includes(e.key)) return;
    const btns = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>("[data-sel-button]:not(:disabled)"));
    const i = btns.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    e.preventDefault();
    const next = btns[(i + (e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : btns.length - 1)) % btns.length];
    next.focus();
  };
  return <div role={multi ? "group" : "radiogroup"} aria-label={label} onKeyDown={onKey} className={className}>{children}</div>;
}

/* Role card — State=Off|On|Primary (a SelectionCard with the primary-role control) */
export function RoleCard({ icon, title, description, state, onToggle, onMakePrimary }: { icon: IconName; title: string; description: string; state: "off" | "on" | "primary"; onToggle: () => void; onMakePrimary?: () => void }) {
  return (
    <SelectionCard icon={icon} title={title} description={description} selected={state !== "off"} onToggle={onToggle}>
      {state === "primary" && <p className="t-label-s pointer-events-none flex items-center gap-1 rounded-full bg-bg-inverse px-2.5 py-1 text-signature-gold"><Icon name="star" size={12} />Primary role</p>}
      {state === "on" && onMakePrimary && (
        <button type="button" onClick={onMakePrimary} className="t-label-s rounded-full border border-border-default px-2.5 py-1 text-text-accent hover:border-signature-gold">Make primary</button>
      )}
    </SelectionCard>
  );
}

/* Visibility menu — pill opens a menu with one line of explanation per mode */
export function VisibilityMenu({ name, value, onChange, allowed = ["public", "members", "request", "private"], locked }: { name?: string; value: Vis; onChange?: (v: Vis) => void; allowed?: Vis[]; locked?: boolean }) {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState<Vis>(value);
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [open]);
  if (locked || v === "never") return <VisibilityPill mode="never" chevron={false} />;
  return (
    <div ref={ref} className="relative inline-block">
      {name && <input type="hidden" name={name} value={v} />}
      <button type="button" aria-haspopup="menu" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className="rounded-full">
        <VisibilityPill mode={v} />
      </button>
      {open && (
        <div id={id} role="menu" className="elev-overlay absolute right-0 z-30 mt-2 w-[340px] max-w-[calc(100vw-32px)] rounded-ds-lg border border-border-default bg-bg-surface p-2">
          <p className="t-overline px-3 pb-1 pt-2 text-text-tertiary">Who can see this</p>
          {allowed.map((m) => (
            <button key={m} type="button" role="menuitemradio" aria-checked={v === m} onClick={() => { setV(m); onChange?.(m); setOpen(false); }}
              className={cx("ds-motion flex w-full items-start gap-3 rounded-ds-md px-3 py-2.5 text-left hover:bg-bg-subtle", v === m && "bg-bg-accent-soft")}>
              <Icon name={VIS[m].icon} size={20} className="mt-0.5 text-text-secondary" />
              <span className="flex flex-1 flex-col"><span className="t-label-m text-text-primary">{VIS[m].label}</span><span className="t-caption text-text-secondary">{VIS[m].help}</span></span>
              {v === m && <Icon name="check" size={18} className="mt-0.5 text-text-accent" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* Dialog — Tone=Default|Destructive (desktop); becomes Sheet on mobile */
export function Dialog({ open, onClose, title, children, actions, tone = "default" }: { open: boolean; onClose: () => void; title: ReactNode; children?: ReactNode; actions?: ReactNode; tone?: "default" | "destructive" }) {
  const ref = useRef<HTMLDivElement>(null);
  // Callers pass a new onClose on every render; read it through a ref so typing inside the dialog never
  // re-runs the open effect (which would pull focus back to the panel after each keystroke).
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const k = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    document.addEventListener("keydown", k);
    return () => { document.removeEventListener("keydown", k); prev?.focus(); };
  }, [open]);
  if (!open) return null;
  // Rendered into the shell root (keeps brand fonts) or <body>, so no page wrapper (e.g. the page-entrance animation's stacking context) can trap it under the sticky header.
  const panel = (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-bg-inverse/50 md:items-center" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} tabIndex={-1} role={tone === "destructive" ? "alertdialog" : "dialog"} aria-modal="true" aria-label={typeof title === "string" ? title : undefined}
        className="elev-overlay flex max-h-[92dvh] w-full flex-col gap-4 overflow-y-auto rounded-t-ds-lg bg-bg-surface p-6 outline-none md:w-[480px] md:rounded-ds-lg animate-[ds-rise_180ms_ease-out]">
        <span className="mx-auto h-1 w-10 rounded-full bg-border-default md:hidden" aria-hidden />
        <h2 className="t-h3 text-text-primary">{title}</h2>
        {children && <div className="t-body-m text-text-secondary">{children}</div>}
        {actions && <div className="flex flex-col-reverse gap-3 pt-2 md:flex-row md:justify-end">{actions}</div>}
      </div>
    </div>
  );
  if (typeof document === "undefined") return panel;
  return createPortal(panel, document.querySelector(".bdp-admin, .bdp") ?? document.body);
}

/* Drawer — a focused side task. Desktop/tablet: a 640px panel docked right at full viewport height.
   Phone: full screen. Header (title + context) and footer (actions) stay put; only the body scrolls.
   Portalled to the shell root so no page wrapper (transforms, stacking contexts) can crop it. */
export function Drawer({ open = true, onClose, title, description, children, footer, labelId = "drawer-title" }: { open?: boolean; onClose: () => void; title: ReactNode; description?: ReactNode; children: ReactNode; footer: ReactNode; labelId?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>("input:not([type=hidden]):not([type=file]):not(.sr-only), select, textarea")?.focus({ preventScroll: true });
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector("[role=alertdialog],[data-drawer-confirm]")) closeRef.current(); };
    document.addEventListener("keydown", k);
    const o = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", k); document.body.style.overflow = o; prev?.focus(); };
  }, [open]);
  if (!open) return null;
  const panel = (
    <div className="fixed inset-0 z-50 flex justify-end bg-bg-inverse/50" onMouseDown={(e) => e.target === e.currentTarget && onClose()} data-drawer-backdrop>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={labelId}
        className="elev-overlay flex h-dvh w-full flex-col bg-bg-surface md:w-[min(640px,calc(100vw-48px))] md:rounded-l-ds-lg animate-[ds-rise_180ms_ease-out]" data-drawer>
        <header className="flex shrink-0 items-start gap-3 border-b border-border-default px-5 py-4 md:px-8 md:py-5">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <h2 id={labelId} className="t-h3 text-text-primary">{title}</h2>
            {description && <p className="t-body-s text-text-secondary">{description}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 flex size-11 shrink-0 items-center justify-center rounded-ds-md text-text-secondary hover:bg-bg-subtle"><Icon name="x" size={22} /></button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain" data-drawer-body>{children}</div>
        <footer className="flex shrink-0 flex-wrap items-center gap-3 border-t border-border-default bg-bg-surface px-5 py-3 pb-[max(12px,env(safe-area-inset-bottom))] md:px-8 md:py-4">{footer}</footer>
      </div>
    </div>
  );
  if (typeof document === "undefined") return panel;
  return createPortal(panel, document.querySelector(".bdp-admin, .bdp") ?? document.body);
}

/* Toast — 44px dark pill, auto-dismiss. Rendered by Sonner (stacking, swipe to dismiss, pause on hover, aria-live).
   API unchanged: set `message`, and the toast fires once; `onDone` clears it so the same message can fire again. */
export function Toast({ message, onDone, tone = "success" }: { message: string | null; onDone: () => void; tone?: "success" | "error" }) {
  useEffect(() => {
    if (!message) return;
    toast(message, { icon: <Icon name={tone === "error" ? "alert-circle" : "check-circle"} size={18} />, duration: tone === "error" ? 6000 : 3200 });
    onDone();
  }, [message, onDone, tone]);
  return null;
}

/* Mounted once in the root layout. Bottom-centre, above the mobile tab bar; design-system tokens, no Sonner theme. */
export function Toaster() {
  return (
    <SonnerToaster
      position="bottom-center"
      offset={32}
      mobileOffset={{ bottom: 96 }}
      visibleToasts={3}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast: "bdp t-label-m flex min-h-11 w-full items-center gap-2 rounded-ds-md !bg-bg-inverse px-4 py-3 !text-text-on-inverse elev-overlay",
          icon: "flex shrink-0 items-center",
          title: "t-label-m",
        },
      }}
    />
  );
}

/* Tab — Selected=Off|On */
export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="tablist" className="no-scrollbar flex gap-1 overflow-x-auto border-b border-border-default">
      {tabs.map((t) => (
        <button key={t.value} role="tab" aria-selected={value === t.value} onClick={() => onChange(t.value)}
          className={cx("ds-motion t-label-m -mb-px min-h-11 shrink-0 whitespace-nowrap border-b-2 px-3 py-2", value === t.value ? "border-action-primary font-semibold text-text-primary" : "border-transparent text-text-secondary hover:border-border-default hover:text-text-primary")}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

/* OTP input — 6 boxes (one real input underneath for paste/autofill) */
export function OtpInput({ name = "code", length = 6, error, disabled, autoFocus = true }: { name?: string; length?: number; error?: boolean; disabled?: boolean; autoFocus?: boolean }) {
  const [v, setV] = useState("");
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className="relative" onClick={() => ref.current?.focus()}>
      <input ref={ref} name={name} value={v} disabled={disabled} autoFocus={autoFocus} inputMode="numeric" autoComplete="one-time-code" aria-label="Verification code" aria-invalid={error || undefined}
        maxLength={length} onChange={(e) => setV(e.target.value.replace(/\D/g, "").slice(0, length))}
        className="peer absolute inset-0 z-10 h-full w-full cursor-text opacity-0" />
      <div className="flex gap-2 sm:gap-3" aria-hidden>
        {Array.from({ length }).map((_, i) => {
          const active = i === Math.min(v.length, length - 1);
          return (
            <span key={i} className={cx("ds-motion t-h2 flex h-14 w-12 items-center justify-center rounded-ds-md bg-bg-surface text-text-primary sm:w-14",
              error ? "border-2 border-status-error" : active ? "border border-border-strong peer-focus:border-2 peer-focus:border-border-focus" : "border border-border-strong",
              active && !error && "[.peer:focus~div_&]:border-2 [.peer:focus~div_&]:border-border-focus")}>
              {v[i] ?? ""}
            </span>
          );
        })}
      </div>
    </div>
  );
}

/* Upload tile — State=Empty|Uploading|Done|Failed; mobile camera capture + XHR progress + local preview */
export function UploadTile({ label, hint = "JPG, PNG or PDF · up to 5 MB", accept = "image/jpeg,image/png,application/pdf", purpose, name, onUploaded, required }: { label: string; hint?: string; accept?: string; purpose: string; name: string; onUploaded?: (id: string) => void; required?: boolean }) {
  const [state, setState] = useState<"empty" | "uploading" | "done" | "failed">("empty");
  const [progress, setProgress] = useState(0);
  const [file, setFile] = useState<{ id: string; name: string; preview?: string } | null>(null);
  const [err, setErr] = useState("");
  const inputId = useId();
  const camId = useId();

  useEffect(() => () => { if (file?.preview) URL.revokeObjectURL(file.preview); }, [file?.preview]);

  function pick(f: File | undefined) {
    if (!f) return;
    const allowed = accept.split(",").map((s) => s.trim()).filter(Boolean);
    if (allowed.length && !allowed.some((t) => f.type === t || (t.endsWith("/*") && f.type.startsWith(t.slice(0, -1))))) {
      setState("failed"); setErr("Unsupported file type. Use JPG, PNG or PDF."); return;
    }
    if (f.size > 5 * 1024 * 1024) { setState("failed"); setErr("File is larger than 5 MB."); return; }

    setState("uploading"); setProgress(10); setErr("");
    const fd = new FormData(); fd.append("file", f); fd.append("kind", purpose);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/upload");
    xhr.upload.onprogress = (ev) => { if (ev.lengthComputable) setProgress(Math.max(10, Math.round((ev.loaded / ev.total) * 95))); };
    xhr.onload = () => {
      try {
        const j = JSON.parse(xhr.responseText || "{}");
        if (xhr.status >= 200 && xhr.status < 300 && j.id) {
          const preview = f.type.startsWith("image/") ? URL.createObjectURL(f) : undefined;
          setFile({ id: j.id, name: f.name, preview });
          setProgress(100);
          setState("done");
          onUploaded?.(j.id);
        } else {
          setState("failed"); setErr(j.error || "Upload failed. Tap to try again.");
        }
      } catch {
        setState("failed"); setErr("Upload failed. Tap to try again.");
      }
    };
    xhr.onerror = () => { setState("failed"); setErr("Network error during upload. Check connection and try again."); };
    xhr.send(fd);
  }

  return (
    <div className="flex flex-col gap-2">
      <div className={cx("ds-motion relative flex min-h-[148px] w-full flex-col items-center justify-center gap-2 rounded-ds-lg border border-dashed p-4 text-center",
        state === "failed" ? "border-status-error bg-status-error-bg" : state === "done" ? "border-solid border-border-default bg-bg-surface" : "border-border-strong bg-bg-subtle hover:bg-bg-muted")}>
        <input id={inputId} type="file" accept={accept} className="absolute inset-0 cursor-pointer opacity-0" aria-label={label} onChange={(e) => pick(e.target.files?.[0])} disabled={state === "uploading"} />
        {file && <input type="hidden" name={name} value={file.id} />}
        {required && !file && <input tabIndex={-1} aria-hidden className="pointer-events-none absolute bottom-0 h-px w-px opacity-0" required value="" onChange={() => {}} />}
        {file?.preview && state === "done" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={file.preview} alt="Selected preview" className="h-16 w-16 rounded-ds-md object-cover border border-border-default" />
        ) : (
          <Icon name={state === "done" ? "check-circle" : state === "failed" ? "alert-circle" : state === "uploading" ? "refresh" : "upload"} size={24}
            className={cx(state === "done" ? "text-status-success" : state === "failed" ? "text-status-error" : "text-text-accent", state === "uploading" && "animate-spin")} />
        )}
        <p className="t-label-m text-text-primary">{state === "done" ? file?.name : state === "uploading" ? `Uploading… ${progress}%` : label}</p>
        {state === "uploading" && (
          <div className="h-1.5 w-40 overflow-hidden rounded-full bg-border-subtle" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-1.5 rounded-full bg-action-primary transition-all" style={{ width: `${progress}%` }} />
          </div>
        )}
        <p className={cx("t-caption", state === "failed" ? "text-status-error" : "text-text-secondary")}>{state === "failed" ? err : state === "done" ? "Uploaded · tap to replace" : hint}</p>
      </div>
      {accept.includes("image/") && state !== "uploading" && (
        <label htmlFor={camId} className="t-label-s inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 self-start rounded-ds-md border border-border-default bg-bg-surface px-3 py-1.5 text-text-accent hover:bg-bg-subtle sm:hidden">
          <input id={camId} type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
          <Icon name="image" size={16} />Take photo with camera
        </label>
      )}
    </div>
  );
}
