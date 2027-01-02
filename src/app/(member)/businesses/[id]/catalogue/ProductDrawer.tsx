"use client";
// Figma H2 · Product form — right drawer on desktop (12:437), full-screen task on mobile (37:3004).
import { useActionState, useEffect, useRef, useState } from "react";
import type React from "react";
import { Alert, Button, Icon, SelectField, TextField, cx, type Vis } from "@/design/ui";
import { Chip, Dialog, Drawer, Toggle, VisibilityMenu } from "@/design/interactive";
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
      <div className="flex flex-wrap gap-2">
        {ids.map((id, i) => (
          <div key={id} className="relative size-24 overflow-hidden rounded-ds-md bg-bg-muted">
            <input type="hidden" name="photo" value={id} />
            {/* eslint-disable-next-line @next/next/no-img-element -- private member media (/api/media checks the session); the image optimiser fetches without the member's cookie */}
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

function Group({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-5 border-b border-border-default px-5 py-6 last:border-b-0 md:px-8" aria-label={title}>
      <div className="flex flex-col gap-0.5"><h3 className="t-overline text-text-tertiary">{title}</h3>{hint && <p className="t-body-s text-text-secondary">{hint}</p>}</div>
      {children}
    </section>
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
  const [confirm, setConfirm] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const e = state?.errors ?? {};
  const n = Object.keys(e).length;
  const val = (k: string, d: string | number | undefined) => sv?.[k] ?? (d == null ? "" : String(d));
  const showPrice = mode !== "request" && mode !== "hidden";

  useEffect(() => { if (state?.ok) onSaved(); }, [state, onSaved]);
  // A failed save brings the error summary into view.
  useEffect(() => { if (n) top.current?.scrollIntoView({ block: "start" }); }, [state, n]);
  const tryClose = () => (dirty && !pending ? setConfirm(true) : onClose());

  return (
    <>
      <Drawer onClose={tryClose} title={itemId ? "Edit product" : "Add product"} description="Shown in your catalogue and on your Passport, depending on who can see it."
        footer={<>
          {onDelete && <Button type="button" variant="ghost" onClick={onDelete} className="text-status-error">Delete</Button>}
          <span className="flex-1" />
          {dirty && <span className="t-caption hidden text-text-tertiary sm:inline" data-unsaved>Unsaved changes</span>}
          <Button type="button" variant="secondary" onClick={tryClose}>Cancel</Button>
          <Button type="submit" form="product-form" disabled={pending}>{pending ? "Saving…" : itemId ? "Save changes" : "Save product"}</Button>
        </>}>
        <form id="product-form" action={action} onChange={() => setDirty(true)} noValidate>
          <div ref={top} className="scroll-mt-4" />
          {n > 0 && <div className="px-5 pt-6 md:px-8"><Alert tone="error" title={n === 1 ? "1 thing needs your attention" : `${n} things need your attention`}>{Object.values(e).join(" ")}</Alert></div>}
          <Group title="Photos" hint={`The first photo is the cover. Up to ${MAX_PHOTOS}, JPG or PNG, 5 MB each.`}>
            <Photos initial={i?.photos ?? []} />
          </Group>
          <Group title="Product details">
            <TextField id="name" label="Product name" defaultValue={val("name", i?.name)} error={e.name} maxLength={120} />
            <SelectField key={`group:${sv?.group ?? ""}`} id="group" label="Group" required={false} placeholder={groups.length ? "No group" : "No groups yet"} hint={groups.length ? undefined : "Create groups from Manage groups on the catalogue page."} options={groups} defaultValue={val("group", i?.group)} />
            <div className="grid gap-5 sm:grid-cols-2">
              <TextField id="sku" label="SKU / code" required={false} defaultValue={val("sku", i?.sku)} maxLength={40} />
              <SelectField key={`unit:${sv?.unit ?? ""}`} id="unit" label="Unit" required={false} placeholder="Select a unit" options={UNITS} defaultValue={val("unit", i?.unit)} />
            </div>
          </Group>
          <Group title="Pricing">
            <fieldset className="flex flex-col gap-3">
              <legend className="t-label-m mb-3 text-text-primary">How is it priced?</legend>
              <input type="hidden" name="priceMode" value={mode} />
              <div className="flex flex-wrap gap-2">{PRODUCT_PRICING.map((p) => <Chip key={p.value} label={p.label} selected={mode === p.value} onToggle={() => { setMode(p.value); setDirty(true); }} />)}</div>
            </fieldset>
            {mode === "range" && <div className="grid gap-5 sm:grid-cols-2">
              <TextField id="priceFrom" label="From (₹)" inputMode="decimal" defaultValue={val("priceFrom", i?.price?.from)} error={e.priceFrom} />
              <TextField id="priceTo" label="To (₹)" inputMode="decimal" defaultValue={val("priceTo", i?.price?.to)} error={e.priceTo} />
            </div>}
            {(mode === "fixed" || mode === "from") && <TextField id="priceAmount" label={mode === "from" ? "From (₹)" : "Price (₹)"} inputMode="decimal" defaultValue={val("priceAmount", i?.price?.amount)} error={e.priceAmount} />}
            <TextField id="minOrder" label="Minimum order" required={false} placeholder="e.g. 10 jars" defaultValue={val("minOrder", i?.minOrder)} maxLength={60} />
          </Group>
          <Group title="Availability">
            <SelectField key={`availability:${sv?.availability ?? ""}`} id="availability" label="Stock status" required={false} options={AVAILABILITY} defaultValue={val("availability", i?.availability ?? "in_stock")} />
            <div className="flex flex-col divide-y divide-border-default rounded-ds-md border border-border-default px-4">
              <Toggle name="enquiry" label="Show “Send enquiry” on this item" defaultChecked={sv ? sv.enquiry === "on" : i?.enquiry ?? true} />
              <Toggle name="featured" label="Feature on my Passport" defaultChecked={sv ? sv.featured === "on" : i?.featured ?? false} />
              <Toggle name="seasonal" label="Seasonal item" defaultChecked={sv ? sv.seasonal === "on" : i?.seasonal ?? false} />
            </div>
          </Group>
          <Group title="Who can see it">
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3"><span className="t-label-m text-text-primary">This item</span><VisibilityMenu name="visibility" value={(val("visibility", i?.visibility ?? "public") as Vis)} allowed={ALLOWED} /></div>
              {showPrice && <div className="flex flex-wrap items-center justify-between gap-3"><span className="t-label-m text-text-primary">Its price</span><VisibilityMenu name="priceVis" value={(val("priceVis", i?.priceVis ?? "public") as Vis)} allowed={ALLOWED} /></div>}
            </div>
          </Group>
        </form>
      </Drawer>
      <Dialog open={confirm} tone="destructive" onClose={() => setConfirm(false)} title="Discard unsaved changes?" actions={<>
        <Button type="button" variant="secondary" onClick={() => setConfirm(false)}>Keep editing</Button>
        <Button type="button" variant="danger" onClick={() => { setConfirm(false); onClose(); }}>Discard</Button>
      </>}>Your changes to this product haven’t been saved.</Dialog>
    </>
  );
}
