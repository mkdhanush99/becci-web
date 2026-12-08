"use client";
// Layout from Figma C1/D1/E1/F1: "YOUR PROFILE" step nav (left, desktop) + 600px form card + Save and continue.
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Alert, Button, ButtonLink, FieldShell, Icon, SelectField, TextField, VisibilityPill, inputClass, cx } from "@/design/ui";
import { Chip, Radio, Toggle, VisibilityMenu } from "@/design/interactive";
import { FlowActions } from "@/design/flow";
import type { PField, PStep } from "@/lib/profiles";
import type { Vis } from "@/design/ui";
import { saveProfileStep } from "./actions";

type Nav = { role: string; label: string; steps: { nav: string; href: string; done: boolean; current: boolean }[] }[];
type Vals = Record<string, unknown>;

export default function ProfileWizard({ role, label, stepIdx, total, step, initial, nav, nextRole, backHref }: { role: string; label: string; stepIdx: number; total: number; step: PStep; initial: Vals; nav: Nav; nextRole?: string; backHref: string }) {
  const router = useRouter();
  const [v, setV] = useState<Vals>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [savedAt, setSavedAt] = useState<string>(initial.updatedAt ? "Saved earlier" : "");
  const [pending, start] = useTransition();
  const dirty = useRef(false);
  const set = (k: string, val: unknown) => { dirty.current = true; setV((p) => ({ ...p, [k]: val })); setErrors((e) => { const n = { ...e }; delete n[k]; return n; }); };

  // Autosave a draft (no validation) a moment after edits — "Saved just now".
  useEffect(() => {
    if (!dirty.current) return;
    const t = setTimeout(async () => { const r = await saveProfileStep(role, stepIdx, v, true); if (r && "saved" in r) setSavedAt("Saved just now"); }, 1200);
    return () => clearTimeout(t);
  }, [v, role, stepIdx]);

  const submit = () => start(async () => {
    const r = await saveProfileStep(role, stepIdx, v);
    if (r && "errors" in r && r.errors) setErrors(r.errors);
    else if (r && "next" in r && r.next) router.push(r.next);
  });

  return (
    <div className="bdp-flow mx-auto flex w-full max-w-[1100px] gap-12 px-4 pb-28 pt-6 md:px-8 md:pb-24 md:pt-16">
      <aside className="hidden w-[168px] shrink-0 lg:block" aria-label="Profile steps">
        <p className="t-overline text-text-tertiary">Your profile</p>
        {nav.map((g) => (
          <div key={g.role} className="mt-4">
            <p className="t-body-s mb-1 text-text-primary">{g.label}</p>
            {g.steps.map((s) => (
              <Link key={s.href} href={s.href} aria-current={s.current ? "step" : undefined}
                className={cx("t-body-s ds-motion flex items-center gap-2 rounded-ds-md px-2 py-1.5", s.current ? "bg-bg-accent-soft text-text-accent" : "text-text-secondary hover:bg-bg-muted")}>
                <Icon name={s.current ? "arrow-right" : s.done ? "check-circle" : "clock"} size={16} className={s.done && !s.current ? "text-status-success" : undefined} />{s.nav}
              </Link>
            ))}
          </div>
        ))}
      </aside>
      <main className="flex min-w-0 flex-1 flex-col gap-6 md:max-w-[600px] md:gap-8">
        <div className="flex flex-col gap-3">
          <span className="hidden w-fit items-center rounded-full border border-action-primary/25 bg-bg-surface px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-action-primary md:inline-flex">{label} · Step {stepIdx + 1} of {total}</span>
          <h1 className="flow-title">{step.title}</h1>
          <span aria-hidden className="h-0.5 w-12 bg-signature-gold" />
          {step.lead && <p className="t-body-m md:t-body-l text-text-secondary">{step.lead}</p>}
        </div>
        {Object.keys(errors).length > 0 && <Alert tone="error" title={`${Object.keys(errors).length === 1 ? "1 thing needs" : `${Object.keys(errors).length} things need`} your attention`}>{Object.values(errors).join(" ")}</Alert>}
        <section className="grid gap-6 rounded-ds-lg border border-border-default bg-bg-surface p-4 md:grid-cols-2 md:gap-x-4 md:p-6">
          {step.fields.map((f) => <FieldView key={f.k} f={f} v={v} set={set} errors={errors} />)}
        </section>
        {nextRole && <Alert tone="info" title="You chose more than one role">After this, we will continue with {nextRole}. Your Passport leads with your primary role.</Alert>}
        <FlowActions back={<ButtonLink href={backHref} variant="secondary">Back</ButtonLink>} note={savedAt || undefined}
          primary={<Button icon={pending ? undefined : "arrow-right"} onClick={submit} disabled={pending}>{pending ? "Saving…" : "Save and continue"}</Button>} />
      </main>
    </div>
  );
}

function FieldView({ f, v, set, errors }: { f: PField; v: Vals; set: (k: string, x: unknown) => void; errors: Record<string, string> }) {
  const val = v[f.k];
  const full = "md:col-span-2";
  switch (f.type) {
    case "text":
    case "search":
      return f.type === "text"
        ? <TextField id={f.k} label={f.label} required={!!f.required} hint={f.hint} error={errors[f.k]} value={String(val ?? "")} onChange={(e) => set(f.k, e.target.value)} className={f.half ? "" : full} placeholder={f.placeholder} />
        : (
          <FieldShell id={f.k} label={f.label} required={!!f.required} hint={f.hint} error={errors[f.k]} className={f.half ? "" : full}>
            <div className={cx(inputClass(!!errors[f.k]), "flex items-center gap-2 focus-within:border-2 focus-within:border-border-focus focus-within:px-[15px]")}>
              <Icon name="search" size={20} className="text-text-tertiary" />
              <input id={f.k} value={String(val ?? "")} placeholder={f.placeholder} onChange={(e) => set(f.k, e.target.value)} className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-text-tertiary" />
            </div>
          </FieldShell>
        );
    case "select":
      return (
        <div className={cx("flex items-end gap-3", f.half ? "" : full)}>
          <SelectField id={f.k} label={f.label} required={!!f.required} hint={f.hint} error={errors[f.k]} placeholder="Select" options={f.options} value={String(val ?? "")} onChange={(e) => set(f.k, e.target.value)} />
          {f.never && <VisibilityPill mode="never" chevron={false} className="mb-7 hidden sm:inline-flex" />}
        </div>
      );
    case "radio": {
      const open = f.reveals && f.reveals.when.includes(String(val ?? ""));
      return (
        <fieldset className={cx("flex flex-col gap-1", full)}>
          <legend className="t-label-m mb-2 text-text-primary">{f.label}</legend>
          <div role="radiogroup" aria-label={f.label} className={cx("grid gap-2", f.options.length <= 4 ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3")}>
            {f.options.map((o) => <Radio card key={o} name={f.k} value={o} label={o} checked={val === o} onChange={(x) => set(f.k, x)} />)}
          </div>
          {errors[f.k] && <p className="t-caption flex items-center gap-1 text-status-error"><Icon name="alert-circle" size={16} />{errors[f.k]}</p>}
          {open && (
            <div className="mt-4 grid gap-6 border-l-2 border-border-default pl-4 md:grid-cols-2 md:gap-x-4 animate-[ds-rise_180ms_ease-out]">
              {f.reveals!.fields.map((x) => <FieldView key={x.k} f={x} v={v} set={set} errors={errors} />)}
            </div>
          )}
          {f.reveals?.note && <p className="t-caption mt-3 text-text-secondary">{f.reveals.note}</p>}
        </fieldset>
      );
    }
    case "chips": {
      const sel = Array.isArray(val) ? (val as string[]) : [];
      const opts = [...f.options, ...sel.filter((s) => !f.options.includes(s))];
      return (
        <fieldset className={cx("flex flex-col gap-3", full)}>
          <legend className="t-label-m mb-3 text-text-primary">{f.label}</legend>
          <div className="flex flex-wrap gap-2">
            {opts.map((o) => <Chip key={o} label={o} selected={sel.includes(o)} onToggle={() => set(f.k, sel.includes(o) ? sel.filter((x) => x !== o) : [...sel, o])} />)}
            {f.addable && <AddChip onAdd={(s) => !sel.includes(s) && set(f.k, [...sel, s])} />}
          </div>
        </fieldset>
      );
    }
    case "textarea": {
      const s = String(val ?? "");
      return (
        <div className={cx("flex flex-col gap-2", full)}>
          <div className="flex"><label htmlFor={f.k} className="t-label-m flex-1 text-text-primary">{f.label}</label></div>
          <textarea id={f.k} rows={3} maxLength={f.max} value={s} onChange={(e) => set(f.k, e.target.value)} className={cx(inputClass(false), "resize-y")} />
          <div className="flex items-center gap-3">
            <p className="t-caption flex-1 text-text-secondary">{f.required ? "Required" : "Optional"} · {s.length} / {f.max}{f.hint ? ` · ${f.hint}` : ""}</p>
            {f.vis && <><span className="t-caption text-text-secondary">Who can see this</span><VisibilityMenu name={`${f.k}Vis`} value={(v[`${f.k}Vis`] as Vis) ?? f.vis} onChange={(m) => set(`${f.k}Vis`, m)} /></>}
          </div>
        </div>
      );
    }
    case "toggle":
      return <div className={full}><Toggle label={f.label} checked={val === true} onChange={(c) => set(f.k, c)} /></div>;
    case "visibility":
      return <div className={cx("flex items-center gap-3", full)}><span className="t-body-s text-text-secondary">{f.label}</span><VisibilityMenu value={(val as Vis) ?? f.vis} onChange={(m) => set(f.k, m)} /></div>;
    case "list": {
      const items = Array.isArray(val) ? (val as string[]) : [];
      return (
        <div className={cx("flex flex-col gap-3", full)}>
          <p className="t-label-m text-text-primary">{f.label}</p>
          {items.map((it, i) => (
            <div key={i} className="flex items-center gap-3 rounded-ds-md border border-border-default px-4 py-3">
              <Icon name="package" size={18} className="text-text-secondary" /><span className="t-body-m flex-1">{it}</span>
              <button type="button" aria-label={`Remove ${it}`} onClick={() => set(f.k, items.filter((_, j) => j !== i))} className="text-text-tertiary hover:text-status-error"><Icon name="x" size={18} /></button>
            </div>
          ))}
          {items.length < f.max && <AddLine placeholder={f.placeholder} onAdd={(s) => set(f.k, [...items, s])} />}
        </div>
      );
    }
  }
}

function AddChip({ onAdd }: { onAdd: (s: string) => void }) {
  const [open, setOpen] = useState(false);
  const [s, setS] = useState("");
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="t-label-m min-h-10 rounded-full border border-border-default bg-bg-surface px-4 hover:border-border-strong">+ Add skill</button>;
  const add = () => { const t = s.trim(); if (t) onAdd(t.slice(0, 40)); setS(""); setOpen(false); };
  return <input autoFocus value={s} onChange={(e) => setS(e.target.value)} onBlur={add} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } if (e.key === "Escape") setOpen(false); }} aria-label="New skill" className="t-label-m min-h-10 w-40 rounded-full border-[1.5px] border-border-focus px-4 outline-none" />;
}

function AddLine({ placeholder, onAdd }: { placeholder: string; onAdd: (s: string) => void }) {
  const [s, setS] = useState("");
  const add = () => { const t = s.trim(); if (t) { onAdd(t.slice(0, 80)); setS(""); } };
  return (
    <div className="flex gap-3">
      <input value={s} placeholder={placeholder} onChange={(e) => setS(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} aria-label="Add item" className={cx(inputClass(false), "flex-1")} />
      <Button type="button" variant="secondary" iconLeft="plus" onClick={add}>Add</Button>
    </div>
  );
}
