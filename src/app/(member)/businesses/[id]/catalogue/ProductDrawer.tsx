"use client";
// Figma H2 · Product form — right drawer on desktop (12:437), full-screen task on mobile (37:3004).
import { useActionState, useEffect, useRef, useState } from "react";
import { Alert, Button, Icon, SelectField, TextField, cx, type Vis } from "@/design/ui";
import { Chip, Toggle, VisibilityMenu } from "@/design/interactive";
import { AVAILABILITY, MAX_PHOTOS, PRODUCT_PRICING, UNITS, type ItemData, type ItemVis, type PriceMode } from "@/lib/catalogue";
import { saveProduct, type ItemResult } from "./actions";

export type ProductForm = { name: string; group: string; visibility: ItemVis; featured: boolean };
const ALLOWED: Vis[] = ["public", "members", "private"];

function Photos({ initial }: { initial: string[] }) {
  const [ids, setIds] = useState<string[]>(initial);
  const [state, setState] = useState<{ busy: boolean; err: string }>({ busy: false, err: "" });
  const input = useRef<HTMLInputElement>(null);
  async function add(f: File | undefined) {
    if (!f) return;
    if (!["image/jpeg", "image/png"].includes(f.type)) { setState({ busy: false, err: "Photos must be JPG or PNG." }); return; }
    if (f.size > 5 * 1024 * 1024) { setState({ busy: false, err: "Each photo must be 5 MB or smaller." }); return; }
    setState({ busy: true, err: "" });
    const fd = new FormData(); fd.append("file", f); fd.append("kind", "catalogue_photo");
    const r = await fetch("/api/upload", { method: "POST", body: fd }).then((x) => x.json().catch(() => ({}))).catch(() => ({}));
    if (r.id) { setIds((p) => [...p, r.id]); setState({ busy: false, err: "" }); } else setState({ busy: false, err: r.error || "Upload failed. Try again." });
    if (input.current) input.current.value = "";
  }
  return (
    <div className="flex flex-col gap-2">
      <p className="t-label-m text-text-primary">Photos <span className="t-caption font-normal text-text-secondary">· first photo is the cover · up to {MAX_PHOTOS}</span></p>
      <div className="flex flex-wrap gap-2">
        {ids.map((id, i) => (
          <div key={id} className="relative size-24 overflow-hidden rounded-ds-md bg-bg-muted">
            <input type="hidden" name="photo" value={id} />
            <img src={`/api/media/${id}`} alt={i === 0 ? "Cover photo" : `Photo ${i + 1}`} className="size-full object-cover" />
            {i === 0 && <span className="t-caption absolute inset-x-0 bottom-0 bg-bg-inverse/70 py-0.5 text-center text-text-on-inverse">Cover</span>}
            <button type="button" onClick={() => setIds(ids.filter((x) => x !== id))} aria-label={`Remove photo ${i + 1}`} className="absolute right-1 top-1 flex size-7 items-center justify-center rounded-full bg-bg-surface text-text-secondary elev-overlay"><Icon name="x" size={14} /></button>
          </div>
        ))}
        {ids.length < MAX_PHOTOS && (
          <label className={cx("ds-motion relative flex size-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-ds-md border border-dashed border-border-strong text-text-accent hover:bg-bg-subtle", state.busy && "pointer-events-none opacity-60")}>
            <input ref={input} type="file" accept="image/jpeg,image/png" className="sr-only" aria-label="Add photo" onChange={(e) => add(e.target.files?.[0])} />
            <Icon name={state.busy ? "refresh" : "plus"} size={20} className={state.busy ? "animate-spin" : undefined} />
            <span className="t-caption text-text-secondary">{state.busy ? "Uploading…" : "Add photo"}</span>
          </label>
        )}
      </div>
      {state.err && <p className="t-caption flex items-center gap-1 text-status-error"><Icon name="alert-circle" size={16} />{state.err}</p>}
    </div>
  );
}

export function ProductDrawer({ bizId, itemId, initial, groups, onClose, onSaved, onDelete }: {
  bizId: string; itemId: string | null; initial: (ProductForm & ItemData) | null; groups: string[]; onClose: () => void; onSaved: () => void; onDelete?: () => void;
}) {
  const [state, action, pending] = useActionState<ItemResult, FormData>(saveProduct.bind(null, bizId, itemId), null);
  const i = initial;
  const sv = state?.values;
  const [mode, setMode] = useState<PriceMode>((sv?.priceMode as PriceMode) ?? i?.price?.mode ?? "fixed");
  const [dirty, setDirty] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const e = state?.errors ?? {};
  const n = Object.keys(e).length;
  const val = (k: string, d: string | number | undefined) => sv?.[k] ?? (d == null ? "" : String(d));

  useEffect(() => { if (state?.ok) onSaved(); }, [state, onSaved]);
  // Runs once when the drawer opens: onClose is read through a ref so re-renders while typing never move focus.
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    panel.current?.querySelector<HTMLInputElement>("input:not([type=hidden]):not([type=file])")?.focus();
    const key = (ev: KeyboardEvent) => { if (ev.key === "Escape") closeRef.current(); };
    document.addEventListener("keydown", key);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", key); document.body.style.overflow = ""; prev?.focus(); };
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-bg-inverse/50" onMouseDown={(ev) => ev.target === ev.currentTarget && onClose()}>
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby="drawer-title" className="elev-overlay flex h-full w-full flex-col bg-bg-surface md:w-[560px] animate-[ds-rise_180ms_ease-out]">
        <div className="flex items-center gap-3 border-b border-border-default px-6 py-5">
          <h2 id="drawer-title" className="t-h3 flex-1 text-text-primary">{itemId ? "Edit product" : "Add product"}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="flex size-10 items-center justify-center rounded-ds-md text-text-secondary hover:bg-bg-subtle"><Icon name="x" size={24} /></button>
        </div>
        <form id="product-form" action={action} onChange={() => setDirty(true)} noValidate className="flex flex-1 flex-col gap-5 overflow-y-auto p-6">
          {n > 0 && <Alert tone="error" title={n === 1 ? "1 thing needs your attention" : `${n} things need your attention`}>{Object.values(e).join(" ")}</Alert>}
          <Photos initial={i?.photos ?? []} />
          <TextField id="name" label="Product name" defaultValue={val("name", i?.name)} error={e.name} maxLength={120} />
          <SelectField key={`group:${sv?.group ?? ""}`} id="group" label="Group" required={false} placeholder={groups.length ? "No group" : "No groups yet — add them in Manage groups"} options={groups} defaultValue={val("group", i?.group)} />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField id="sku" label="SKU / code" required={false} defaultValue={val("sku", i?.sku)} maxLength={40} />
            <SelectField key={`unit:${sv?.unit ?? ""}`} id="unit" label="Unit" required={false} placeholder="Select" options={UNITS} defaultValue={val("unit", i?.unit)} />
          </div>
          <fieldset className="flex flex-col gap-3">
            <legend className="t-label-m mb-3 text-text-primary">Pricing</legend>
            <input type="hidden" name="priceMode" value={mode} />
            <div className="flex flex-wrap gap-2">{PRODUCT_PRICING.map((p) => <Chip key={p.value} label={p.label} selected={mode === p.value} onToggle={() => { setMode(p.value); setDirty(true); }} />)}</div>
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-3">
            {mode === "range" && <>
              <TextField id="priceFrom" label="From (₹)" inputMode="decimal" defaultValue={val("priceFrom", i?.price?.from)} error={e.priceFrom} />
              <TextField id="priceTo" label="To (₹)" inputMode="decimal" defaultValue={val("priceTo", i?.price?.to)} error={e.priceTo} />
            </>}
            {(mode === "fixed" || mode === "from") && <TextField id="priceAmount" label={mode === "from" ? "From (₹)" : "Price (₹)"} inputMode="decimal" defaultValue={val("priceAmount", i?.price?.amount)} error={e.priceAmount} className="sm:col-span-2" />}
            <TextField id="minOrder" label="Min. order" required={false} placeholder="e.g. 10 jars" defaultValue={val("minOrder", i?.minOrder)} maxLength={60} className={mode === "request" || mode === "hidden" ? "sm:col-span-3" : ""} />
          </div>
          <SelectField key={`availability:${sv?.availability ?? ""}`} id="availability" label="Availability" required={false} options={AVAILABILITY} defaultValue={val("availability", i?.availability ?? "in_stock")} />
          <div className="flex flex-col">
            <Toggle name="enquiry" label="Show “Send enquiry” on this item" defaultChecked={sv ? sv.enquiry === "on" : i?.enquiry ?? true} />
            <Toggle name="featured" label="Featured on Passport" defaultChecked={sv ? sv.featured === "on" : i?.featured ?? false} />
            <Toggle name="seasonal" label="Seasonal" defaultChecked={sv ? sv.seasonal === "on" : i?.seasonal ?? false} />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="t-body-s text-text-secondary">Who can see this item</span>
            <VisibilityMenu name="visibility" value={(val("visibility", i?.visibility ?? "public") as Vis)} allowed={ALLOWED} />
            {mode !== "request" && mode !== "hidden" && <><span className="t-body-s text-text-secondary">Price:</span><VisibilityMenu name="priceVis" value={(val("priceVis", i?.priceVis ?? "public") as Vis)} allowed={ALLOWED} /></>}
          </div>
        </form>
        <div className="flex items-center gap-3 border-t border-border-default px-6 py-4">
          {onDelete && <Button type="button" variant="ghost" onClick={onDelete} className="text-status-error">Delete</Button>}
          <span className="flex-1" />
          {dirty && <span className="t-caption hidden text-text-tertiary sm:inline">Unsaved changes</span>}
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="product-form" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
        </div>
      </div>
    </div>
  );
}
