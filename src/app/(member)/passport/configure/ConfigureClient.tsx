"use client";
import { useCallback, useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { PassportConfig, PassportView } from "@/lib/passport-types";
import { savePassportConfig } from "@/lib/passport-actions";
import { Button, Icon, TrustNote, cx } from "@/design/ui";
import { Dialog, Tabs, Toast } from "@/design/interactive";
import { MiniPassport } from "@/design/passport/PassportDocument";

type Opt = { value: string; label: string };

export function ConfigureClient({ initial, views, roles, add }: { initial: PassportConfig; views: { public: PassportView; member: PassportView }; roles: Opt[]; add: Record<string, { href: string; cta: string }> }) {
  const router = useRouter();
  const [cfg, setCfg] = useState(initial);
  const [tab, setTab] = useState<"public" | "member">("public");
  const [toast, setToast] = useState<string | null>(null);
  const clearToast = useCallback(() => setToast(null), []);
  const [pending, start] = useTransition();
  const dirty = JSON.stringify(cfg) !== JSON.stringify(initial);

  const move = (i: number, d: -1 | 1) => setCfg((c) => {
    const s = [...c.sections]; const j = i + d;
    if (j < 0 || j >= s.length) return c;
    [s[i], s[j]] = [s[j], s[i]];
    return { ...c, sections: s };
  });
  const toggle = (i: number) => setCfg((c) => ({ ...c, sections: c.sections.map((s, k) => (k === i ? { ...s, on: !s.on } : s)) }));
  const [toastTone, setToastTone] = useState<"success" | "error">("success");
  const save = () => start(async () => {
    try { await savePassportConfig(cfg); } catch { setToastTone("error"); setToast("Couldn’t save. Your changes are still here — try again."); return; }
    router.refresh(); setToastTone("success"); setToast("Passport updated");
  });

  // Unsaved changes are never dropped silently: closing the tab asks the browser, an in-app link asks here.
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  useEffect(() => {
    if (!dirty) return;
    const before = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    const click = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || (url.pathname === location.pathname && url.search === location.search)) return;
      e.preventDefault(); e.stopPropagation();
      setLeaveTo(url.pathname + url.search + url.hash);
    };
    window.addEventListener("beforeunload", before);
    document.addEventListener("click", click, true);
    return () => { window.removeEventListener("beforeunload", before); document.removeEventListener("click", click, true); };
  }, [dirty]);

  const base = views[tab];
  const preview: PassportView = { ...base, sections: cfg.sections.filter((s) => s.on && base[s.key as keyof PassportView] !== undefined).map((s) => s.key) };
  const lead = roles.find((r) => r.value === cfg.leadWith);

  return (
    <main className="flex flex-col gap-6 px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:pb-10 lg:pt-8">
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="flex max-w-[680px] flex-col gap-1.5">
          <Link href="/passport" className="t-label-s flex items-center gap-1 text-text-tertiary hover:text-text-accent"><Icon name="chevron-left" size={16} />Passport</Link>
          <h1 className="page-title">Configure your Passport</h1>
          <p className="t-body-m text-text-secondary">Choose sections and their order. Visibility of each field is set in <Link href="/settings/privacy" className="text-text-accent hover:underline">Privacy</Link>.</p>
        </div>
        <div className="fixed inset-x-0 bottom-16 z-30 flex gap-3 border-t border-border-default bg-bg-surface p-4 md:static md:border-0 md:bg-transparent md:p-0">
          <Button type="button" variant="secondary" className="flex-1 md:flex-none" disabled={!dirty || pending} onClick={() => setCfg(initial)}>Discard</Button>
          <Button type="button" className="flex-1 md:flex-none" disabled={!dirty || pending} onClick={save}>{pending ? "Saving…" : "Save changes"}</Button>
        </div>
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="overflow-hidden rounded-ds-lg border border-border-default bg-bg-surface">
          <div className="flex flex-wrap items-center gap-3 border-b border-border-default px-5 py-3 md:px-6">
            <label htmlFor="lead" className="t-body-m text-text-secondary">Lead with</label>
            {roles.length > 1
              ? <select id="lead" value={cfg.leadWith} onChange={(e) => setCfg((c) => ({ ...c, leadWith: e.target.value }))} className="t-body-m min-h-11 rounded-ds-md border border-border-default bg-bg-surface px-3 text-[16px] text-text-primary">
                  {roles.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                </select>
              : <span className="t-label-s rounded-full bg-status-info-bg px-2 py-1 text-status-info">{lead?.label ?? "Your role"}</span>}
            <span className="t-caption text-text-tertiary">Sets your headline. Save to apply.</span>
          </div>
          <ol className="flex flex-col divide-y divide-border-default">
            {cfg.sections.map((s, i) => {
              const empty = !s.count;
              return (
                <li key={s.key} className="flex items-center gap-3 px-4 py-3 md:px-6" data-section={s.key}>
                  <div className="flex flex-col">
                    <button type="button" aria-label={`Move ${s.label} up`} disabled={i === 0} onClick={() => move(i, -1)} className="flex size-8 items-center justify-center rounded-ds-sm text-text-tertiary hover:bg-bg-muted disabled:opacity-30"><Icon name="chevron-left" size={16} className="rotate-90" /></button>
                    <button type="button" aria-label={`Move ${s.label} down`} disabled={i === cfg.sections.length - 1} onClick={() => move(i, 1)} className="flex size-8 items-center justify-center rounded-ds-sm text-text-tertiary hover:bg-bg-muted disabled:opacity-30"><Icon name="chevron-left" size={16} className="-rotate-90" /></button>
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <p className={cx("t-body-m", empty ? "text-text-tertiary" : "text-text-primary")}>{s.label}{s.count ? ` (${s.count})` : ""}</p>
                    {empty ? <p className="t-caption text-text-tertiary">Nothing added yet</p> : s.note && <p className="t-caption text-text-tertiary">{s.note}</p>}
                  </div>
                  {empty ? (
                    <Link href={add[s.key]?.href ?? "/profile?tab=profile"} className="t-label-m inline-flex min-h-11 shrink-0 items-center gap-1 text-text-accent hover:underline" data-add={s.key}>{add[s.key]?.cta ?? "Add"}<Icon name="arrow-right" size={14} /></Link>
                  ) : (
                  <label className="flex min-h-11 cursor-pointer items-center gap-3">
                    <input type="checkbox" role="switch" className="peer sr-only" checked={s.on} onChange={() => toggle(i)} aria-label={`Show ${s.label}`} />
                    <span className="ds-motion relative h-6 w-10 shrink-0 rounded-full bg-border-strong peer-checked:bg-action-primary peer-focus-visible:shadow-[0_0_0_2px_#fff,0_0_0_4px_var(--color-border-focus)] peer-checked:[&>span]:translate-x-4">
                      <span className="ds-motion absolute left-[3px] top-[3px] size-[18px] rounded-full bg-white" />
                    </span>
                    <span className="t-body-m w-12 text-text-primary">{s.on ? "Shown" : "Off"}</span>
                  </label>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
        <div className="flex flex-col gap-4">
          <Tabs tabs={[{ value: "public", label: "Public" }, { value: "member", label: "BECCI members" }]} value={tab} onChange={setTab} />
          <MiniPassport view={preview} />
          <TrustNote>Changes update your live Passport immediately after saving and apply to PDFs generated afterwards. PDFs already shared cannot be recalled.</TrustNote>
        </div>
      </div>
      <Toast message={toast} onDone={clearToast} tone={toastTone} />
      <Dialog open={!!leaveTo} onClose={() => setLeaveTo(null)} title="Leave without saving?"
        actions={<>
          <Button type="button" variant="secondary" onClick={() => setLeaveTo(null)}>Keep editing</Button>
          <Button type="button" onClick={() => { const to = leaveTo!; setLeaveTo(null); setCfg(initial); router.push(to); }}>Discard changes</Button>
        </>}>
        <p className="t-body-m text-text-secondary">Your section changes are not saved yet. Save them first, or discard them and leave.</p>
      </Dialog>
    </main>
  );
}
