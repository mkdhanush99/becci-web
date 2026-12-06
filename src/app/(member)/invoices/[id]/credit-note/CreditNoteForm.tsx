"use client";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Alert, Button, FieldShell, SelectField, TextField, inputClass } from "@/design/ui";
import { Dialog } from "@/design/interactive";
import { CREDIT_REASONS, calcInvoice, fromMilli, parseMilli, parsePaise, proRata, rateLabel, rupees } from "@/lib/gst";
import { issueCreditNoteAction } from "../../actions";

type Line = { position: number; description: string; hsn: string; kind: string; unit: string; gstRate: number; qtyMilli: number; taxable: number; remainingTaxable: number; remainingQty: number };
type F = { id: string; number: string; invoiceDate: string; deadline: string; interState: boolean; lines: Line[] };
type Row = { on: boolean; mode: "qty" | "value"; qty: string; value: string };
const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export function CreditNoteForm({ f, today }: { f: F; today: string }) {
  const router = useRouter();
  const [date, setDate] = useState(today);
  const [reason, setReason] = useState("return");
  const [note, setNote] = useState("");
  const [rows, setRows] = useState<Row[]>(f.lines.map(() => ({ on: false, mode: "qty", qty: "", value: "" })));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  const set = (i: number, p: Partial<Row>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...p } : x)));

  const taxables = rows.map((r, i) => {
    const l = f.lines[i];
    if (!r.on) return 0;
    if (r.mode === "qty") { const q = parseMilli(r.qty) ?? 0; return Math.min(l.remainingTaxable, proRata(l.taxable, Math.min(q, l.remainingQty), l.qtyMilli)); }
    return Math.min(l.remainingTaxable, parsePaise(r.value) ?? 0);
  });
  const calc = useMemo(() => calcInvoice(f.lines.map((l, i) => ({ qtyMilli: 1000, rate: taxables[i], discountType: "pct" as const, discountVal: 0, gstRate: l.gstRate })), "A", f.interState ? "B" : "A"),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(taxables), f.interState]);
  const t = calc.totals;

  const submit = () => start(async () => {
    const r = await issueCreditNoteAction(f.id, { date, reason, note, lines: rows.map((x, i) => ({ position: f.lines[i].position, mode: x.mode, qty: x.qty, value: x.value })).filter((_, i) => rows[i].on) });
    setConfirm(false);
    if (!r.ok) { setErrors(r.errors); requestAnimationFrame(() => document.querySelector<HTMLElement>("[data-form-error]")?.focus()); return; }
    router.push(`/invoices/${r.id}?issued=1`);
  });
  const errCount = Object.keys(errors).length;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex min-w-0 flex-col gap-6">
        {errCount > 0 && <div tabIndex={-1} data-form-error><Alert tone="error" title={errors.form ?? errors.lines ?? "Check the highlighted fields"} /></div>}
        <section className="flex flex-col gap-4 rounded-ds-lg border border-border-default bg-bg-surface p-5">
          <h2 className="t-h3 text-text-primary">Details</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField id="cn-date" name="" label="Credit note date" type="date" min={f.invoiceDate} max={today < f.deadline ? today : f.deadline} value={date} onChange={(e) => setDate(e.target.value)} error={errors.date}
              hint={`Must be on or before ${new Date(`${f.deadline}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}.`} />
            <SelectField id="cn-reason" name="" label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} options={CREDIT_REASONS.map(([value, label]) => ({ value, label }))} error={errors.reason} />
          </div>
          <FieldShell id="cn-note" label="Note" required={reason === "other"} error={errors.note} hint="Printed on the credit note.">
            <textarea id="cn-note" rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} className={inputClass(!!errors.note)} aria-invalid={!!errors.note || undefined} />
          </FieldShell>
        </section>

        <section className="flex flex-col gap-3" aria-labelledby="cn-lines">
          <h2 id="cn-lines" className="t-h3 text-text-primary">What to credit</h2>
          <p className="t-body-s -mt-1 text-text-secondary">Choose the lines. Credit a returned quantity, or a value only (for a discount or price correction).</p>
          {f.lines.map((l, i) => {
            const r = rows[i], done = l.remainingTaxable === 0;
            const e = (k: string) => errors[`lines.${l.position}.${k}`];
            return (
              <fieldset key={l.position} disabled={done} className={cx("flex flex-col gap-3 rounded-ds-lg border bg-bg-surface p-4", r.on ? "border-text-accent" : "border-border-default", done && "opacity-60")} data-cn-line={l.position}>
                <label className="flex cursor-pointer items-start gap-3">
                  <input type="checkbox" checked={r.on} onChange={(ev) => set(i, { on: ev.target.checked })} className="mt-1 size-5 accent-[var(--color-action-primary)]" aria-label={`Credit line ${i + 1}: ${l.description}`} />
                  <span className="min-w-0 flex-1">
                    <span className="t-label-m block text-text-primary">{l.description || `Line ${i + 1}`}</span>
                    <span className="t-caption text-text-secondary">{l.kind === "service" ? "SAC" : "HSN"} {l.hsn} · {fromMilli(l.qtyMilli)} {l.unit} · taxable {rupees(l.taxable)} · GST {rateLabel(l.gstRate)}</span>
                    <span className="t-caption block text-text-tertiary">{done ? "Fully credited already." : `Still available: ${rupees(l.remainingTaxable)}${l.remainingQty !== l.qtyMilli ? ` · ${fromMilli(l.remainingQty)} ${l.unit}` : ""}`}</span>
                  </span>
                  {r.on && <span className="t-label-m tabular-nums text-text-primary">{rupees(calc.lines[i]?.amount ?? 0)}</span>}
                </label>
                {r.on && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <SelectField id={`cn${i}-mode`} name="" label="Credit by" value={r.mode} onChange={(ev) => set(i, { mode: ev.target.value as Row["mode"] })}
                      options={[{ value: "qty", label: "Quantity returned" }, { value: "value", label: "Value only" }]} />
                    {r.mode === "qty"
                      ? <TextField id={`cn${i}-qty`} name="" label={`Quantity returned (${l.unit})`} inputMode="decimal" value={r.qty} onChange={(ev) => set(i, { qty: ev.target.value })} error={e("qty")} hint={`Up to ${fromMilli(l.remainingQty)}`} />
                      : <TextField id={`cn${i}-value`} name="" label="Taxable value to credit (₹)" inputMode="decimal" value={r.value} onChange={(ev) => set(i, { value: ev.target.value })} error={e("value")} hint={`Up to ${rupees(l.remainingTaxable)}, before GST`} />}
                  </div>
                )}
              </fieldset>
            );
          })}
        </section>
      </div>

      <aside className="flex flex-col gap-3 rounded-ds-lg border border-border-default bg-bg-surface p-5 lg:sticky lg:top-24" aria-label="Credit total">
        <p className="t-label-m text-text-secondary">{f.interState ? "IGST reversed" : "CGST + SGST reversed"}</p>
        <dl className="t-body-s flex flex-col gap-1 tabular-nums" data-cn-totals>
          {([["Taxable value", t.taxable], ...(f.interState ? [["IGST", t.igst]] : [["CGST", t.cgst], ["SGST", t.sgst]]), ...(t.roundOff ? [["Round off", t.roundOff]] : [])] as [string, number][]).map(([k, x]) => (
            <div key={k} className="flex justify-between" data-row={k}><dt className="text-text-secondary">{k}</dt><dd>{x < 0 ? `− ${rupees(-x)}` : rupees(x)}</dd></div>
          ))}
        </dl>
        <div className="flex items-baseline justify-between border-t border-border-default pt-3">
          <span className="t-label-m">Total credit</span><span className="t-h2 font-serif4 tabular-nums" data-cn-total={t.total}>{rupees(t.total)}</span>
        </div>
        <Button type="button" disabled={pending || t.total <= 0} onClick={() => setConfirm(true)}>Issue credit note</Button>
        <p className="t-caption text-text-tertiary">Credit notes get their own number series and cannot be edited after issue.</p>
      </aside>

      <Dialog open={confirm} onClose={() => setConfirm(false)} title={`Issue a credit note for ${rupees(t.total)}?`}
        actions={<><Button type="button" variant="secondary" onClick={() => setConfirm(false)}>Go back</Button><Button type="button" disabled={pending} onClick={submit}>{pending ? "Issuing…" : "Issue credit note"}</Button></>}>
        It is numbered and linked to invoice {f.number}, and reduces the balance on that invoice. You can cancel it later if it was a mistake.
      </Dialog>
    </div>
  );
}
