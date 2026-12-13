"use client";
// Create / edit a draft invoice with live GST calculation. Saving keeps it as a draft; issuing gives it the next number.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Alert, Button, FieldShell, Icon, SelectField, TextField, inputClass } from "@/design/ui";
import { Checkbox, Dialog, Toast } from "@/design/interactive";
import { GST_RATES, STATES, UNITS, amountInWords, calcInvoice, fromIstDate, istDate, parseMilli, parsePaise, rateLabel, rupees, stateName } from "@/lib/gst";
import type { CustomerInput, InvoiceInput, ItemInput } from "@/lib/invoices";
import { CustomerFields, emptyCustomer } from "./CustomerFields";
import { saveInvoiceAction } from "./actions";

type Saved = CustomerInput & { id: string };
const newItem = (gst: boolean): ItemInput => ({ description: "", hsn: "", kind: "goods", qty: "1", unit: "NOS", rate: "", discountType: "pct", discount: "", gstRate: gst ? 1800 : 0 });
const addDays = (d: string, n: number) => istDate(new Date(fromIstDate(d).getTime() + n * 864e5));
const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export function InvoiceEditor({ id, initial, customers, seller, today, kind = "invoice" }: {
  id: string | null; initial: InvoiceInput; customers: Saved[]; today: string; kind?: "invoice" | "quote";
  seller: { stateCode: string; dueDays: number; gaps: string[]; businessName: string; gst: boolean };
}) {
  const router = useRouter();
  const qt = kind === "quote", base = qt ? "/quotes" : "/invoices";
  const [v, setV] = useState<InvoiceInput>(initial);
  const [dueTouched, setDueTouched] = useState(!!id);
  const [posTouched, setPosTouched] = useState(!!id && !!initial.placeOfSupply && initial.placeOfSupply !== initial.customer.stateCode);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [mode, setMode] = useState<"saved" | "new">(initial.customer.id ? "saved" : customers.length && !initial.customer.name ? "saved" : "new");

  const pos = v.placeOfSupply || v.customer.stateCode;
  const calc = useMemo(() => calcInvoice(v.items.map((it) => ({
    qtyMilli: parseMilli(it.qty) ?? 0, rate: parsePaise(it.rate) ?? 0, discountType: it.discountType,
    discountVal: parsePaise(it.discount || "0") ?? 0, gstRate: seller.gst ? it.gstRate : 0,
  })), seller.stateCode, pos), [v.items, seller.stateCode, pos, seller.gst]);
  const t = calc.totals;

  const set = <K extends keyof InvoiceInput>(k: K, x: InvoiceInput[K]) => setV((p) => ({ ...p, [k]: x }));
  const setItem = (i: number, patch: Partial<ItemInput>) => setV((p) => ({ ...p, items: p.items.map((it, j) => (j === i ? { ...it, ...patch } : it)) }));
  const setCustomer = (c: CustomerInput) => setV((p) => ({ ...p, customer: c, placeOfSupply: posTouched ? p.placeOfSupply : c.stateCode }));
  const err = (k: string) => errors[k];

  const submit = (issue: boolean) => start(async () => {
    const r = await saveInvoiceAction({ ...v, placeOfSupply: pos }, id, issue, kind);
    setConfirm(false);
    if (!r.ok) {
      setErrors(r.errors);
      requestAnimationFrame(() => document.querySelector<HTMLElement>("[aria-invalid=true], [data-form-error]")?.focus());
      return;
    }
    setErrors({});
    if (issue) router.push(`${base}/${r.id}?issued=1`);
    else if (!id) router.replace(`${base}/${r.id}/edit?saved=1`);
    else { setToast("Draft saved"); router.refresh(); }
  });

  const topErrors = [errors.form, errors.profile, errors.items].filter(Boolean);
  const errCount = Object.keys(errors).length;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex min-w-0 flex-col gap-6">
        {!seller.gst && (
          <Alert tone="info" title="Simple bill, no GST">
            You are set up as not registered for GST, so this is a plain bill with no tax. If you are GST-registered, add your GSTIN in <Link href="/invoices/settings" className="font-medium text-text-accent underline">Business details</Link>.
          </Alert>
        )}
        {seller.gaps.length > 0 && (
          <Alert tone="warning" title="You can save drafts now. To issue, add your business details">
            Still needed: {seller.gaps.join(", ")}. <Link href="/invoices/settings" className="font-medium text-text-accent underline">Business details</Link>
          </Alert>
        )}
        {errCount > 0 && (
          <div tabIndex={-1} data-form-error>
            <Alert tone="error" title={topErrors[0] ?? "Check the highlighted fields"}>{topErrors.slice(1).map((x) => <p key={x}>{x}</p>)}{!topErrors.length && `${errCount} field${errCount === 1 ? "" : "s"} need attention.`}</Alert>
          </div>
        )}

        {/* Customer */}
        <section className="flex flex-col gap-4 rounded-ds-lg border border-border-default bg-bg-surface p-5" aria-labelledby="cust-h">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="cust-h" className="t-h3 text-text-primary">Bill to</h2>
            {customers.length > 0 && (
              <div className="flex gap-1 rounded-ds-md bg-bg-muted p-1" role="group" aria-label="Customer">
                {(["saved", "new"] as const).map((k) => (
                  <button key={k} type="button" aria-pressed={mode === k} onClick={() => { setMode(k); if (k === "new") setCustomer(emptyCustomer()); }}
                    className={cx("t-label-m rounded-ds-sm px-3 py-1.5", mode === k ? "bg-bg-surface text-text-primary shadow-sm" : "text-text-secondary")}>{k === "saved" ? "Saved customer" : "New customer"}</button>
                ))}
              </div>
            )}
          </div>
          {mode === "saved" && customers.length > 0 && (
            <SelectField id="customerPick" name="" label="Customer" value={v.customer.id ?? ""} placeholder="Choose a customer"
              options={customers.map((c) => ({ value: c.id, label: c.gstin ? `${c.name} · ${c.gstin}` : c.name }))}
              onChange={(e) => { const c = customers.find((x) => x.id === e.target.value); setCustomer(c ? { ...c } : emptyCustomer()); }} error={err("customer.name")} />
          )}
          {(mode === "new" || !customers.length || v.customer.id) && (
            <div className={cx(mode === "saved" && "border-t border-border-subtle pt-4")}>
              {mode === "saved" && <p className="t-caption mb-3 text-text-secondary">Changes here also update the saved customer.</p>}
              <CustomerFields value={v.customer} onChange={setCustomer} idPrefix="cust"
                errors={Object.fromEntries(Object.entries(errors).filter(([k]) => k.startsWith("customer.")).map(([k, x]) => [k.slice(9), x]))} />
            </div>
          )}
        </section>

        {/* Dates and supply */}
        <section className="flex flex-col gap-4 rounded-ds-lg border border-border-default bg-bg-surface p-5" aria-labelledby="det-h">
          <h2 id="det-h" className="t-h3 text-text-primary">{qt ? "Quotation details" : "Invoice details"}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField id="invoiceDate" name="" label={qt ? "Quotation date" : "Invoice date"} type="date" max={today} value={v.invoiceDate} error={err("invoiceDate")}
              onChange={(e) => { const d = e.target.value; setV((p) => ({ ...p, invoiceDate: d, dueDate: dueTouched || !d ? p.dueDate : addDays(d, seller.dueDays) })); }} />
            <TextField id="dueDate" name="" label={qt ? "Valid until" : "Due date"} type="date" min={v.invoiceDate} value={v.dueDate} error={err("dueDate")}
              onChange={(e) => { setDueTouched(true); set("dueDate", e.target.value); }} />
            {seller.gst && <SelectField id="placeOfSupply" name="" label="Place of supply" value={pos} placeholder="Choose the state" error={err("placeOfSupply")}
              options={STATES.map(([c, n]) => ({ value: c, label: `${n} (${c})` }))} onChange={(e) => { setPosTouched(true); set("placeOfSupply", e.target.value); }}
              hint={pos ? (t.interState ? `Different state from yours (${stateName(seller.stateCode) || "not set"}) → IGST.` : "Same state as yours → CGST + SGST.") : "Usually the customer's state."} />}
            {seller.gst && <div className="flex items-end pb-3"><Checkbox label="Tax payable on reverse charge" checked={v.reverseCharge} onChange={(x) => set("reverseCharge", x)} /></div>}
          </div>
        </section>

        {/* Items */}
        <section className="flex flex-col gap-4" aria-labelledby="items-h">
          <h2 id="items-h" className="t-h3 text-text-primary">Products and services</h2>
          {v.items.map((it, i) => {
            const line = calc.lines[i];
            const k = (f: string) => err(`items.${i}.${f}`);
            return (
              <fieldset key={i} className="flex flex-col gap-4 rounded-ds-lg border border-border-default bg-bg-surface p-5" data-item={i}>
                <div className="flex items-center justify-between">
                  <legend className="t-label-m text-text-secondary">Item {i + 1}</legend>
                  {v.items.length > 1 && <Button type="button" variant="ghost" aria-label={`Remove item ${i + 1}`} onClick={() => set("items", v.items.filter((_, j) => j !== i))}><Icon name="trash" size={18} />Remove</Button>}
                </div>
                <FieldShell id={`it${i}-desc`} label="Description" error={k("description")}>
                  <textarea id={`it${i}-desc`} rows={2} maxLength={300} value={it.description} onChange={(e) => setItem(i, { description: e.target.value })} className={inputClass(!!k("description"))} aria-invalid={!!k("description") || undefined} />
                </FieldShell>
                {seller.gst && <div className="grid gap-4 sm:grid-cols-3">
                  <SelectField id={`it${i}-kind`} name="" label="Type" value={it.kind} onChange={(e) => setItem(i, { kind: e.target.value as "goods" | "service" })} options={[{ value: "goods", label: "Goods (HSN)" }, { value: "service", label: "Service (SAC)" }]} />
                  <TextField id={`it${i}-hsn`} name="" label={it.kind === "service" ? "SAC code" : "HSN code"} inputMode="numeric" maxLength={8} value={it.hsn} onChange={(e) => setItem(i, { hsn: e.target.value.replace(/\D/g, "") })} error={k("hsn")}
                    hint={it.kind === "service" ? "6 digits starting 99" : "4, 6 or 8 digits"} />
                  <SelectField id={`it${i}-gst`} name="" label="GST rate" value={String(it.gstRate)} onChange={(e) => setItem(i, { gstRate: Number(e.target.value) })} options={GST_RATES.map((r) => ({ value: String(r), label: rateLabel(r) }))} error={k("gstRate")} />
                </div>}
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                  <TextField id={`it${i}-qty`} name="" label="Quantity" inputMode="decimal" value={it.qty} onChange={(e) => setItem(i, { qty: e.target.value })} error={k("qty")} />
                  <SelectField id={`it${i}-unit`} name="" label="Unit" value={it.unit} onChange={(e) => setItem(i, { unit: e.target.value })} options={UNITS.map(([u, n]) => ({ value: u, label: `${u} · ${n}` }))} />
                  <TextField id={`it${i}-rate`} name="" label="Price per unit (₹)" inputMode="decimal" value={it.rate} onChange={(e) => setItem(i, { rate: e.target.value })} error={k("rate")} placeholder="0.00" />
                  <FieldShell id={`it${i}-disc`} label="Discount" required={false} error={k("discount")}>
                    <div className="flex">
                      <input id={`it${i}-disc`} inputMode="decimal" value={it.discount} onChange={(e) => setItem(i, { discount: e.target.value })} placeholder="0" aria-invalid={!!k("discount") || undefined}
                        className={cx(inputClass(!!k("discount")), "min-w-0 rounded-r-none")} />
                      <select aria-label="Discount type" value={it.discountType} onChange={(e) => setItem(i, { discountType: e.target.value as "pct" | "amt" })}
                        className="t-body-m rounded-r-ds-md border border-l-0 border-border-strong bg-bg-subtle px-2 text-text-primary">
                        <option value="pct">%</option><option value="amt">₹</option>
                      </select>
                    </div>
                  </FieldShell>
                </div>
                <dl className="t-body-s flex flex-wrap justify-between gap-x-6 gap-y-1 rounded-ds-md bg-bg-subtle px-3 py-2 tabular-nums" aria-live="polite" data-line-total={line?.amount}>
                  {seller.gst && <div className="flex gap-2"><dt className="text-text-secondary">Taxable</dt><dd>{rupees(line?.taxable ?? 0)}</dd></div>}
                  {!seller.gst ? null : t.interState ? <div className="flex gap-2"><dt className="text-text-secondary">IGST</dt><dd>{rupees(line?.igst ?? 0)}</dd></div>
                    : <div className="flex gap-2"><dt className="text-text-secondary">CGST + SGST</dt><dd>{rupees((line?.cgst ?? 0) + (line?.sgst ?? 0))}</dd></div>}
                  <div className="flex gap-2 font-semibold"><dt>Amount</dt><dd>{rupees(line?.amount ?? 0)}</dd></div>
                </dl>
              </fieldset>
            );
          })}
          {v.items.length < 100 && <Button type="button" variant="secondary" iconLeft="plus" className="self-start" onClick={() => set("items", [...v.items, newItem(seller.gst)])}>Add item</Button>}
        </section>

        <section className="flex flex-col gap-4 rounded-ds-lg border border-border-default bg-bg-surface p-5" aria-labelledby="notes-h">
          <h2 id="notes-h" className="t-h3 text-text-primary">Notes and terms</h2>
          <FieldShell id="notes" label="Notes for the customer" required={false}>
            <textarea id="notes" rows={2} maxLength={1000} value={v.notes} onChange={(e) => set("notes", e.target.value)} className={inputClass()} />
          </FieldShell>
          <FieldShell id="terms" label="Terms and conditions" required={false}>
            <textarea id="terms" rows={3} maxLength={1000} value={v.terms} onChange={(e) => set("terms", e.target.value)} className={inputClass()} />
          </FieldShell>
        </section>
      </div>

      {/* Summary */}
      <aside className="flex flex-col gap-4 lg:sticky lg:top-24" aria-label={qt ? "Quotation total" : "Invoice total"}>
        <div className="flex flex-col gap-3 rounded-ds-lg border border-border-default bg-bg-surface p-5">
          <p className="t-label-m text-text-secondary">{qt && !seller.gst ? "Quotation · no GST" : !seller.gst ? "Bill · no GST" : t.interState ? "Inter-state supply · IGST" : pos ? "Intra-state supply · CGST + SGST" : "Choose the place of supply"}</p>
          <dl className="t-body-s flex flex-col gap-1 tabular-nums" data-editor-totals>
            {([["Subtotal", t.subtotal], ...(t.discount ? [["Discount", -t.discount]] : []), ...(seller.gst ? [["Taxable value", t.taxable]] : []),
              ...(!seller.gst ? [] : t.interState ? [["IGST", t.igst]] : [["CGST", t.cgst], ["SGST", t.sgst]]), ...(t.roundOff ? [["Round off", t.roundOff]] : [])] as [string, number][]).map(([k, x]) => (
              <div key={k} className="flex justify-between" data-row={k}><dt className="text-text-secondary">{k}</dt><dd>{x < 0 ? `− ${rupees(-x)}` : rupees(x)}</dd></div>
            ))}
          </dl>
          <div className="flex items-baseline justify-between border-t border-border-default pt-3">
            <span className="t-label-m text-text-primary">Total</span>
            <span className="t-h2 font-serif4 tabular-nums text-text-primary" data-editor-total={t.total}>{rupees(t.total)}</span>
          </div>
          <p className="t-caption italic text-text-secondary">{amountInWords(t.total)}</p>
          <div className="flex flex-col gap-2 pt-1">
            <Button type="button" disabled={pending} onClick={() => setConfirm(true)}>{qt ? "Save and send" : "Save and issue"}</Button>
            <Button type="button" variant="secondary" disabled={pending} onClick={() => submit(false)}>{pending ? "Saving…" : "Save draft"}</Button>
          </div>
          <p className="t-caption text-text-tertiary">{qt ? "Drafts can be changed or deleted. A sent quotation gets the next quotation number. It never uses an invoice number." : "Drafts can be changed or deleted. Issued invoices get the next number and cannot be edited."}</p>
        </div>
      </aside>

      <Dialog open={confirm} onClose={() => setConfirm(false)} title={qt ? "Send this quotation?" : seller.gst ? "Issue this invoice?" : "Issue this bill?"}
        actions={<><Button type="button" variant="secondary" onClick={() => setConfirm(false)}>Keep as draft</Button><Button type="button" disabled={pending} onClick={() => submit(true)}>{pending ? (qt ? "Saving…" : "Issuing…") : qt ? `Send for ${rupees(t.total)}` : `Issue for ${rupees(t.total)}`}</Button></>}>
        {qt ? "It gets the next quotation number. Then share it on WhatsApp, email it or download the PDF. When the customer agrees, turn it into an invoice in one tap."
          : "It gets the next invoice number for this financial year. After issuing you can download, print, email and mark it paid, but not change it."}
      </Dialog>
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}
