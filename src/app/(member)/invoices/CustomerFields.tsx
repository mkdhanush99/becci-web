"use client";
// Customer details (controlled). Used by the customer dialog and the invoice editor.
import { FieldShell, SelectField, TextField, inputClass } from "@/design/ui";
import { STATES, gstinProblem, gstinState, normGstin } from "@/lib/gst";
import type { CustomerInput } from "@/lib/invoices";

export { emptyCustomer } from "@/lib/gst";

export function CustomerFields({ value, onChange, errors = {}, idPrefix = "c" }: { value: CustomerInput; onChange: (v: CustomerInput) => void; errors?: Record<string, string>; idPrefix?: string }) {
  const set = (k: keyof CustomerInput, x: string) => onChange({ ...value, [k]: x });
  const g = normGstin(value.gstin);
  const live = g.length === 15 ? gstinProblem(g) : null;
  const id = (k: string) => `${idPrefix}-${k}`;
  return (
    <div className="flex flex-col gap-4">
      <TextField id={id("name")} name="" label="Customer name" value={value.name} onChange={(e) => set("name", e.target.value)} error={errors.name} maxLength={120} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id={id("gstin")} name="" label="Customer GSTIN" required={false} value={value.gstin} maxLength={15} autoCapitalize="characters"
          onChange={(e) => { const x = normGstin(e.target.value); onChange({ ...value, gstin: x, ...(x.length === 15 && !gstinProblem(x) ? { stateCode: gstinState(x) } : {}) }); }}
          error={errors.gstin ?? live} hint="Leave empty for an unregistered customer." />
        <SelectField id={id("stateCode")} name="" label="State" value={value.stateCode} onChange={(e) => set("stateCode", e.target.value)} placeholder="Choose"
          options={STATES.map(([c, n]) => ({ value: c, label: `${n} (${c})` }))} error={errors.stateCode} />
      </div>
      <FieldShell id={id("address")} label="Billing address" required={false} error={errors.address}>
        <textarea id={id("address")} rows={2} maxLength={300} value={value.address} onChange={(e) => set("address", e.target.value)} className={inputClass(!!errors.address)} />
      </FieldShell>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id={id("city")} name="" label="City" required={false} value={value.city} onChange={(e) => set("city", e.target.value)} error={errors.city} />
        <TextField id={id("pincode")} name="" label="PIN code" required={false} inputMode="numeric" maxLength={6} value={value.pincode} onChange={(e) => set("pincode", e.target.value)} error={errors.pincode} />
        <TextField id={id("email")} name="" label="Email" required={false} type="email" value={value.email} onChange={(e) => set("email", e.target.value)} error={errors.email} hint="Used when you email an invoice." />
        <TextField id={id("phone")} name="" label="Phone" required={false} type="tel" value={value.phone} onChange={(e) => set("phone", e.target.value)} error={errors.phone} />
      </div>
    </div>
  );
}
