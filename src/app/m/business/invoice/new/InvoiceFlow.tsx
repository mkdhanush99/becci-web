"use client";
// Guided invoice: Customer → Items → Dates → Review. The paper preview above every step is computed with the same
// GST maths the server stores (src/lib/gst.ts). Issue saves a draft first, then issues it, so a retry never duplicates;
// the success state appears only after the server returns the invoice number.
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import NumberFlow from "@number-flow/react";
import { Check, ChevronLeft, Download, Minus, Plus, Share2, Trash2, X, FileText } from "lucide-react";
import { calcInvoice, GST_RATES, parseMilli, parsePaise, rateLabel, STATES, stateName, UNITS } from "@/lib/gst";
import type { CustomerInput, ItemInput } from "@/lib/invoices";
import { payLinkAction, saveInvoiceAction } from "@/app/(member)/invoices/actions";
import { Sheet } from "@/mobile/Sheet";

type Customer = CustomerInput & { id?: string };
type Seller = { name: string; gstin: string; stateCode: string; gst: boolean; gaps: string[] };
const STEPS = ["Customer", "Items", "Dates", "Review"] as const;
const blankCustomer = (): Customer => ({ name: "", gstin: "", address: "", city: "", stateCode: "", pincode: "", email: "", phone: "" });
const blankItem = (gst: boolean): ItemInput => ({ description: "", hsn: "", kind: "goods", qty: "1", unit: "NOS", rate: "", discountType: "pct", discount: "", gstRate: gst ? 1800 : 0 });
const money = (p: number) => `₹${(p / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const nice = (d: string) => (d ? new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "");
const stepOf = (k: string) => (k.startsWith("customer") ? 0 : k.startsWith("items") ? 1 : ["invoiceDate", "dueDate", "placeOfSupply"].includes(k) ? 2 : 3);

export function InvoiceFlow({ today, due, terms, seller, customers }: { today: string; due: string; terms: string; seller: Seller; customers: Customer[] }) {
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState<"next" | "back">("next");
  const [customer, setCustomer] = useState<Customer>(blankCustomer());
  const [newCustomer, setNewCustomer] = useState(customers.length === 0);
  const [items, setItems] = useState<ItemInput[]>([]);
  const [edit, setEdit] = useState<{ i: number; v: ItemInput } | null>(null);
  const [flash, setFlash] = useState(-1);
  const [dates, setDates] = useState({ invoiceDate: today, dueDate: due, placeOfSupply: "", notes: "", terms });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [draftId, setDraftId] = useState<string | null>(null);
  const [done, setDone] = useState<{ id: string; number: string } | null>(null);
  const [busy, start] = useTransition();
  const [shareMsg, setShareMsg] = useState("");

  const pos = dates.placeOfSupply || customer.stateCode;
  const calc = useMemo(() => calcInvoice(items.map((it) => ({ qtyMilli: parseMilli(it.qty) ?? 0, rate: parsePaise(it.rate) ?? 0, discountType: it.discountType, discountVal: parsePaise(it.discount || "0") ?? 0, gstRate: seller.gst ? Number(it.gstRate) : 0 })), seller.stateCode, pos), [items, pos, seller]);
  const t = calc.totals;
  const dirty = !!customer.name || items.length > 0;

  const go = (n: number) => { setDir(n > step ? "next" : "back"); setStep(n); window.scrollTo({ top: 0 }); };
  const canNext = step === 0 ? !!customer.name.trim() : step === 1 ? items.length > 0 : true;
  const input = () => ({ customer, items, invoiceDate: dates.invoiceDate, dueDate: dates.dueDate, placeOfSupply: pos, reverseCharge: false, notes: dates.notes, terms: dates.terms });

  function issue() {
    setErrors({});
    start(async () => {
      // 1. Save (or update) the draft so a retry reuses it. 2. Issue with full validation.
      let id = draftId;
      if (!id) {
        const d = await saveInvoiceAction(input(), null, false);
        if (!d.ok) { setErrors(d.errors); go(Math.min(...Object.keys(d.errors).map(stepOf))); return; }
        id = d.id; setDraftId(id);
      }
      const r = await saveInvoiceAction(input(), id, true);
      if (!r.ok) { setErrors(r.errors); const s = Math.min(...Object.keys(r.errors).map(stepOf)); if (s !== step) go(s); return; }
      if (r.number) { setDone({ id: r.id, number: r.number }); if ("vibrate" in navigator) navigator.vibrate(8); }
    });
  }
  async function share(id: string, number: string) {
    setShareMsg("");
    const r = await payLinkAction(id);
    if (!r.ok) { setShareMsg(r.error); return; }
    const text = `Invoice ${number} from ${seller.name}`;
    try {
      if (navigator.share) await navigator.share({ title: text, text, url: r.url });
      else { await navigator.clipboard.writeText(r.url); setShareMsg("Payment link copied."); }
    } catch { /* the member closed the share sheet */ }
  }

  if (done) {
    return (
      <div className="flex min-h-dvh flex-col bg-[#F7F5EF] px-5 pt-[calc(48px+env(safe-area-inset-top))] pb-[calc(24px+env(safe-area-inset-bottom))]" data-flow data-invoice-done={done.number}>
        <span className="check-pop mx-auto grid size-20 place-items-center rounded-full bg-[#1F6B4A] text-white"><Check size={40} strokeWidth={2.25} aria-hidden /></span>
        <h1 className="serif mt-6 text-center text-[30px] leading-9">Invoice issued</h1>
        <p className="mt-2 text-center text-[16px] text-[#4A5568]"><span className="num font-semibold text-[#121826]">{done.number}</span> for {customer.name}</p>
        <p className="serif num mt-6 text-center text-[40px] leading-[48px]">{money(t.total)}</p>
        <div className="mt-auto flex flex-col gap-3 pt-10">
          <button type="button" className="mx-btn mx-btn-primary press w-full" onClick={() => share(done.id, done.number)}><Share2 size={20} aria-hidden />Share payment link</button>
          <a href={`/invoices/${done.id}/pdf`} className="mx-btn mx-btn-ghost press w-full"><Download size={20} aria-hidden />Download PDF</a>
          <Link href={`/invoices/${done.id}`} className="mx-btn mx-btn-ghost press w-full"><FileText size={20} aria-hidden />Open invoice</Link>
          {shareMsg && <p role="status" className="text-center text-[14px] text-[#4A5568]">{shareMsg}</p>}
          <Link href="/m" className="press mt-2 inline-flex h-12 items-center justify-center font-semibold text-[#174A78]">Back to Home</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col" data-flow data-invoice-step={STEPS[step]}>
      {/* Header: close, title, step. */}
      <header className="sticky top-0 z-30 bg-[#F7F5EF]/95 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="flex h-14 items-center gap-1 px-2">
          {step > 0
            ? <button type="button" className="iconbtn press" onClick={() => go(step - 1)} aria-label={`Back to ${STEPS[step - 1]}`}><ChevronLeft size={26} strokeWidth={1.75} aria-hidden /></button>
            : <Link href="/m/business" className="iconbtn press" aria-label="Close" onClick={(e) => { if (dirty && !window.confirm("Discard this invoice?")) e.preventDefault(); }}><X size={24} strokeWidth={1.75} aria-hidden /></Link>}
          <h1 className="flex-1 text-center text-[17px] font-semibold">New invoice</h1>
          <span className="num w-12 text-center text-[14px] text-[#5E6878]" aria-label={`Step ${step + 1} of 4`}>{step + 1}/4</span>
        </div>
        <ol className="flex gap-1.5 px-5 pb-3" aria-label="Steps">
          {STEPS.map((s, i) => (
            <li key={s} className="flex-1">
              <span className={`block h-1 rounded-full transition-colors duration-300 ${i <= step ? "bg-[#0A2352]" : "bg-[#D9E2EC]"}`} aria-hidden />
              <span className={`mt-1.5 block text-[12px] ${i === step ? "font-semibold text-[#121826]" : "text-[#5E6878]"}`} aria-current={i === step ? "step" : undefined}>{s}</span>
            </li>
          ))}
        </ol>
      </header>

      {seller.gaps.length > 0 && (
        <div className="mx-5 mb-3 rounded-[16px] bg-[#F6EEDB] px-4 py-3 text-[14px] leading-5 text-[#8A6516]" role="note" data-profile-gaps>
          Before you can issue: {seller.gaps.join(", ")}. <Link href="/invoices/settings" className="font-semibold underline underline-offset-2">Open business details</Link>
        </div>
      )}

      {/* Live paper preview. */}
      <section aria-label="Invoice preview" className="px-5">
        <div className="paper px-4 py-4 text-[12px] leading-4" data-paper>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0"><p className="truncate text-[14px] font-semibold leading-5">{seller.name || "Your business"}</p>{seller.gstin && <p className="text-[#5E6878]">GSTIN {seller.gstin}</p>}</div>
            <div className="text-right"><p className="over text-[#0A2352]">{seller.gst ? "Tax invoice" : "Invoice"}</p><p className="text-[#5E6878]">No. on issue</p></div>
          </div>
          <div className="mt-3 flex justify-between gap-3 border-t border-[#E6ECF2] pt-3">
            <div className="min-w-0"><p className="text-[#5E6878]">Bill to</p><p className={`truncate text-[13px] font-semibold ${customer.name ? "" : "text-[#5E6878]"}`}>{customer.name || "Customer"}</p>{customer.stateCode && <p className="text-[#5E6878]">{stateName(customer.stateCode)}</p>}</div>
            <div className="text-right text-[#5E6878]"><p>{nice(dates.invoiceDate)}</p><p>Due {nice(dates.dueDate)}</p></div>
          </div>
          <ul className="mt-3 border-t border-[#E6ECF2] pt-2">
            {items.length === 0 && <li className="py-1.5 text-[#5E6878]">Items appear here as you add them</li>}
            {items.map((it, i) => (
              <li key={i} className={`flex justify-between gap-3 rounded-[6px] px-1 py-1.5 ${flash === i ? "flash" : ""}`}>
                <span className="min-w-0"><span className="block truncate font-medium text-[#121826]">{it.description || "Item"}</span><span className="text-[#5E6878]">{it.qty} × {money(parsePaise(it.rate) ?? 0)}{seller.gst ? ` · GST ${rateLabel(Number(it.gstRate))}` : ""}</span></span>
                <span className="num shrink-0 font-medium">{money(calc.lines[i]?.amount ?? 0)}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-2 border-t border-[#E6ECF2] pt-2 text-[#4A5568]">
            {seller.gst && <div className="flex justify-between"><dt>Taxable value</dt><dd className="num">{money(t.taxable)}</dd></div>}
            {seller.gst && (t.interState
              ? <div className="flex justify-between"><dt>IGST</dt><dd className="num">{money(t.igst)}</dd></div>
              : <><div className="flex justify-between"><dt>CGST</dt><dd className="num">{money(t.cgst)}</dd></div><div className="flex justify-between"><dt>SGST</dt><dd className="num">{money(t.sgst)}</dd></div></>)}
            {t.roundOff !== 0 && <div className="flex justify-between"><dt>Round off</dt><dd className="num">{money(t.roundOff)}</dd></div>}
            <div className="mt-1 flex items-baseline justify-between text-[#121826]"><dt className="text-[13px] font-semibold">Total</dt><dd className="serif num text-[22px] leading-7"><NumberFlow value={t.total / 100} locales="en-IN" format={{ style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 }} /></dd></div>
          </dl>
        </div>
      </section>

      {/* The step. */}
      <main key={step} className={`flex-1 px-5 pb-6 pt-6 ${dir === "next" ? "step-in-next" : "step-in-back"}`}>
        {step === 0 && (
          <div className="flex flex-col gap-4" data-step-customer>
            <h2 className="text-[22px] font-semibold leading-7">Who is this invoice for?</h2>
            {customers.length > 0 && (
              <div className="seg" role="tablist" aria-label="Customer">
                <button type="button" role="tab" aria-selected={!newCustomer} className="press" onClick={() => setNewCustomer(false)}>Saved customers</button>
                <button type="button" role="tab" aria-selected={newCustomer} className="press" onClick={() => { setNewCustomer(true); setCustomer(blankCustomer()); }}>New customer</button>
              </div>
            )}
            {!newCustomer ? (
              <ul className="group" role="radiogroup" aria-label="Saved customers">
                {customers.map((c) => (
                  <li key={c.id}><button type="button" role="radio" aria-checked={customer.id === c.id} className="row press w-full text-left"
                    onClick={() => { setCustomer(c); setDates((d) => ({ ...d, placeOfSupply: c.stateCode })); }}>
                    <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{c.name}</span><span className="block truncate text-[14px] text-[#4A5568]">{[c.city, stateName(c.stateCode), c.gstin].filter(Boolean).join(" · ") || "No address saved"}</span></span>
                    <span className={`grid size-6 shrink-0 place-items-center rounded-full ${customer.id === c.id ? "bg-[#0A2352] text-white" : "ring-2 ring-inset ring-[#D9E2EC]"}`} aria-hidden>{customer.id === c.id && <Check size={14} strokeWidth={3} />}</span>
                  </button></li>
                ))}
              </ul>
            ) : (
              <div className="flex flex-col gap-4">
                <F label="Customer or business name" err={errors["customer.name"]}><input className="input" autoComplete="organization" value={customer.name} onChange={(e) => setCustomer({ ...customer, name: e.target.value })} /></F>
                <F label="Phone (optional)" err={errors["customer.phone"]}><input className="input" type="tel" inputMode="tel" autoComplete="tel" value={customer.phone} onChange={(e) => setCustomer({ ...customer, phone: e.target.value })} /></F>
                <F label="Email (optional)" err={errors["customer.email"]}><input className="input" type="email" autoComplete="email" autoCapitalize="none" value={customer.email} onChange={(e) => setCustomer({ ...customer, email: e.target.value })} /></F>
                {seller.gst && <F label="Customer GSTIN (optional)" err={errors["customer.gstin"]}><input className="input uppercase" autoCapitalize="characters" value={customer.gstin} onChange={(e) => setCustomer({ ...customer, gstin: e.target.value })} /></F>}
                <F label="Address" err={errors["customer.address"]}><input className="input" autoComplete="street-address" value={customer.address} onChange={(e) => setCustomer({ ...customer, address: e.target.value })} /></F>
                <div className="grid grid-cols-2 gap-3">
                  <F label="City" err={errors["customer.city"]}><input className="input" autoComplete="address-level2" value={customer.city} onChange={(e) => setCustomer({ ...customer, city: e.target.value })} /></F>
                  <F label="Pincode" err={errors["customer.pincode"]}><input className="input" inputMode="numeric" autoComplete="postal-code" maxLength={6} value={customer.pincode} onChange={(e) => setCustomer({ ...customer, pincode: e.target.value.replace(/\D/g, "") })} /></F>
                </div>
                <F label="State" err={errors["customer.stateCode"]}>
                  <select className="input" value={customer.stateCode} onChange={(e) => { setCustomer({ ...customer, stateCode: e.target.value }); setDates((d) => ({ ...d, placeOfSupply: e.target.value })); }}>
                    <option value="">Choose a state</option>{STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
                  </select>
                </F>
              </div>
            )}
          </div>
        )}

        {step === 1 && (
          <div className="flex flex-col gap-4" data-step-items>
            <h2 className="text-[22px] font-semibold leading-7">What are you billing?</h2>
            {errors.items && <p className="err" role="alert">{errors.items}</p>}
            {items.length > 0 && (
              <ul className="group">
                {items.map((it, i) => (
                  <li key={i} className="flex items-center gap-2 pl-4">
                    <button type="button" className="press flex min-h-[64px] min-w-0 flex-1 flex-col justify-center py-2 text-left" onClick={() => setEdit({ i, v: { ...it } })} aria-label={`Edit ${it.description}`}>
                      <span className="truncate font-semibold">{it.description}</span>
                      <span className="num text-[14px] text-[#4A5568]">{it.qty} {it.unit} × {money(parsePaise(it.rate) ?? 0)} = {money(calc.lines[i]?.amount ?? 0)}</span>
                      {Object.keys(errors).some((k) => k.startsWith(`items.${i}.`)) && <span className="err">{Object.entries(errors).find(([k]) => k.startsWith(`items.${i}.`))?.[1]}</span>}
                    </button>
                    <button type="button" className="iconbtn press" onClick={() => setItems(items.filter((_, j) => j !== i))} aria-label={`Remove ${it.description}`}><Trash2 size={20} strokeWidth={1.75} className="text-[#A23B2A]" aria-hidden /></button>
                  </li>
                ))}
              </ul>
            )}
            <button type="button" className="mx-btn mx-btn-soft press w-full" onClick={() => setEdit({ i: -1, v: blankItem(seller.gst) })} data-add-item><Plus size={20} aria-hidden />{items.length ? "Add another item" : "Add an item"}</button>
          </div>
        )}

        {step === 2 && (
          <div className="flex flex-col gap-4" data-step-dates>
            <h2 className="text-[22px] font-semibold leading-7">Dates and terms</h2>
            <div className="grid grid-cols-2 gap-3">
              <F label="Invoice date" err={errors.invoiceDate}><input className="input" type="date" max={today} value={dates.invoiceDate} onChange={(e) => setDates({ ...dates, invoiceDate: e.target.value })} /></F>
              <F label="Due date" err={errors.dueDate}><input className="input" type="date" min={dates.invoiceDate} value={dates.dueDate} onChange={(e) => setDates({ ...dates, dueDate: e.target.value })} /></F>
            </div>
            {seller.gst && (
              <F label="Place of supply" err={errors.placeOfSupply} hint={pos ? (t.interState ? "Another state: IGST applies." : "Same state: CGST and SGST apply.") : undefined}>
                <select className="input" value={pos} onChange={(e) => setDates({ ...dates, placeOfSupply: e.target.value })}>
                  <option value="">Choose a state</option>{STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
                </select>
              </F>
            )}
            <F label="Note to customer (optional)"><textarea className="input min-h-24 py-3" value={dates.notes} onChange={(e) => setDates({ ...dates, notes: e.target.value })} /></F>
            <F label="Terms (optional)"><textarea className="input min-h-24 py-3" value={dates.terms} onChange={(e) => setDates({ ...dates, terms: e.target.value })} /></F>
          </div>
        )}

        {step === 3 && (
          <div className="flex flex-col gap-4" data-step-review>
            <h2 className="text-[22px] font-semibold leading-7">Review and issue</h2>
            <dl className="group">
              {[["Customer", customer.name], ["Items", `${items.length} ${items.length === 1 ? "line" : "lines"}`], ["Invoice date", nice(dates.invoiceDate)], ["Due", nice(dates.dueDate)], ...(seller.gst ? [["Place of supply", stateName(pos) || "Not chosen"], ["Tax", t.interState ? `IGST ${money(t.igst)}` : `CGST ${money(t.cgst)} + SGST ${money(t.sgst)}`]] : [])].map(([k, v]) => (
                <div key={k} className="row min-h-[52px]"><dt className="flex-1 text-[14px] text-[#4A5568]">{k}</dt><dd className="num text-right font-medium">{v}</dd></div>
              ))}
            </dl>
            {(errors.form || errors.profile) && <p className="err rounded-[12px] bg-[#F7E4E0] px-4 py-3" role="alert">{errors.form || errors.profile}</p>}
            <p className="text-[14px] text-[#5E6878]">Issuing gives the invoice its number. Issued invoices cannot be edited; you can cancel or issue a credit note later.</p>
          </div>
        )}
      </main>

      {/* Footer action, in the thumb zone. */}
      <footer className="sticky bottom-0 z-20 bg-[#F7F5EF]/95 px-5 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3 backdrop-blur">
        {step < 3
          ? <button type="button" className="mx-btn mx-btn-primary press w-full" disabled={!canNext} onClick={() => go(step + 1)} data-next>Continue to {STEPS[step + 1].toLowerCase()}</button>
          : <button type="button" className="mx-btn mx-btn-primary press w-full" disabled={busy || seller.gaps.length > 0} onClick={issue} data-issue>{busy ? "Issuing…" : `Issue invoice · ${money(t.total)}`}</button>}
      </footer>

      <ItemSheet edit={edit} gst={seller.gst} onClose={() => setEdit(null)} onSave={(v) => {
        const next = [...items]; const i = edit && edit.i >= 0 ? edit.i : next.length;
        next[i] = v; setItems(next); setEdit(null); setFlash(i); setTimeout(() => setFlash(-1), 900);
      }} />
    </div>
  );
}

function F({ label, err, hint, children }: { label: string; err?: string; hint?: string; children: React.ReactNode }) {
  return <label className="mx-field"><span>{label}</span>{children}{hint && !err && <span className="text-[13px] text-[#5E6878]">{hint}</span>}{err && <span className="err" role="alert">{err}</span>}</label>;
}

function ItemSheet({ edit, gst, onClose, onSave }: { edit: { i: number; v: ItemInput } | null; gst: boolean; onClose: () => void; onSave: (v: ItemInput) => void }) {
  const [v, setV] = useState<ItemInput | null>(null);
  const [seen, setSeen] = useState<typeof edit>(null);
  if (edit !== seen) { setSeen(edit); setV(edit?.v ?? null); }
  const qty = parseMilli(v?.qty ?? "") ?? 0;
  const step = (d: number) => v && setV({ ...v, qty: String(Math.max(0, Math.round((qty + d * 1000) / 1000 * 1000) / 1000)) });
  const ok = !!v && !!v.description.trim() && (parsePaise(v.rate) ?? 0) > 0 && qty > 0;
  return (
    <Sheet open={!!edit} onClose={onClose} title={edit && edit.i >= 0 ? "Edit item" : "Add item"}>
      {v && (
        <form className="flex flex-col gap-4 pt-1" onSubmit={(e) => { e.preventDefault(); if (ok) onSave(v); }} data-item-sheet>
          <div className="seg" role="tablist" aria-label="Type">
            {(["goods", "service"] as const).map((k) => <button key={k} type="button" role="tab" aria-selected={v.kind === k} className="press" onClick={() => setV({ ...v, kind: k })}>{k === "goods" ? "Goods" : "Service"}</button>)}
          </div>
          <F label="Description"><input className="input" value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} autoFocus /></F>
          {gst && <F label={v.kind === "goods" ? "HSN code" : "SAC code"} hint="4 to 8 digits, from your GST records"><input className="input" inputMode="numeric" maxLength={8} value={v.hsn} onChange={(e) => setV({ ...v, hsn: e.target.value.replace(/\D/g, "") })} /></F>}
          <div className="mx-field"><span>Quantity</span>
            <div className="flex items-center gap-2">
              <button type="button" className="iconbtn press bg-[#E6EDF5]" onClick={() => step(-1)} aria-label="Decrease quantity" disabled={qty <= 1000}><Minus size={20} aria-hidden /></button>
              <input className="input num flex-1 text-center text-[18px] font-semibold" inputMode="decimal" aria-label="Quantity" value={v.qty} onChange={(e) => setV({ ...v, qty: e.target.value.replace(/[^\d.]/g, "") })} />
              <button type="button" className="iconbtn press bg-[#E6EDF5]" onClick={() => step(1)} aria-label="Increase quantity"><Plus size={20} aria-hidden /></button>
              <select className="input w-[112px]" aria-label="Unit" value={v.unit} onChange={(e) => setV({ ...v, unit: e.target.value })}>{UNITS.map(([u, n]) => <option key={u} value={u}>{n}</option>)}</select>
            </div>
          </div>
          <F label="Price per unit (₹)"><input className="input num" inputMode="decimal" placeholder="0.00" value={v.rate} onChange={(e) => setV({ ...v, rate: e.target.value.replace(/[^\d.]/g, "") })} /></F>
          {gst && (
            <fieldset className="mx-field"><legend className="mb-1.5 text-[14px] font-medium text-[#4A5568]">GST rate</legend>
              <div className="flex flex-wrap gap-2">{GST_RATES.map((r) => <button key={r} type="button" className="chip press" aria-pressed={Number(v.gstRate) === r} onClick={() => setV({ ...v, gstRate: r })}>{rateLabel(r)}</button>)}</div>
            </fieldset>
          )}
          <button type="submit" className="mx-btn mx-btn-primary press mt-2 w-full" disabled={!ok}>{edit && edit.i >= 0 ? "Save item" : "Add to invoice"}</button>
        </form>
      )}
    </Sheet>
  );
}
