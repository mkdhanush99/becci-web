"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { Alert, Button, FieldShell, SelectField, TextField, inputClass } from "@/design/ui";
import { UploadTile } from "@/design/interactive";
import { ACCENTS, STATES, gstinProblem, gstinState, normGstin } from "@/lib/gst";
import { saveProfileAction, type FormState } from "../actions";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export function ProfileForm({ initial, saved, logoUrl }: { initial: Record<string, string>; saved: boolean; logoUrl: string | null }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveProfileAction, {});
  const v = state.values ?? initial;
  return (
    <form action={action} className="flex max-w-[760px] flex-col gap-8" noValidate>
      {state.ok && <Alert tone="success" title="Business details saved">New invoices use these details. <Link href="/invoices/new" className="font-medium text-text-accent underline">Create an invoice</Link></Alert>}
      {state.errors && <Alert tone="error" title="Check the highlighted fields">{Object.keys(state.errors).length} field{Object.keys(state.errors).length === 1 ? "" : "s"} need attention.</Alert>}
      {!saved && !state.ok && <Alert tone="info" title="We filled in what we know from your membership application">Check each field and save.</Alert>}
      <Fields key={state.at ?? 0} v={v} e={state.errors ?? {}} logoUrl={logoUrl} />
      <div className="sticky bottom-0 -mx-4 flex gap-3 border-t border-border-default bg-bg-page/95 px-4 py-3 backdrop-blur lg:static lg:mx-0 lg:border-0 lg:bg-transparent lg:p-0">
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save business details"}</Button>
      </div>
    </form>
  );
}

function Fields({ v, e, logoUrl }: { v: Record<string, string>; e: Record<string, string>; logoUrl: string | null }) {
  const [gstin, setGstin] = useState(v.gstin ?? "");
  const [stateCode, setStateCode] = useState(v.stateCode ?? "");
  const [accent, setAccent] = useState(v.accent || "navy");
  const [removeLogo, setRemoveLogo] = useState(false);
  const g = normGstin(gstin);
  const live = g.length === 15 ? gstinProblem(g) : null;
  return (
    <>
      <fieldset className="flex flex-col gap-4">
        <legend className="t-h3 mb-3 text-text-primary">Business</legend>
        <TextField id="businessName" label="Legal or trade name" defaultValue={v.businessName} error={e.businessName} autoComplete="organization" />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField id="gstin" label="GSTIN" required={false} value={gstin} maxLength={15} autoCapitalize="characters"
            onChange={(ev) => { const x = normGstin(ev.target.value); setGstin(x); if (x.length === 15 && !gstinProblem(x)) setStateCode(gstinState(x)); }}
            error={e.gstin ?? live} hint={!e.gstin && !live && g.length === 15 ? "Format and check character are correct." : "Leave empty if you are not GST-registered: you will issue simple bills without GST."} />
          <TextField id="pan" label="PAN" required={false} defaultValue={v.pan} maxLength={10} autoCapitalize="characters" error={e.pan} />
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-4">
        <legend className="t-h3 mb-3 text-text-primary">Address and contact</legend>
        <FieldShell id="address" label="Address" error={e.address}>
          <textarea id="address" name="address" rows={2} defaultValue={v.address} maxLength={300} className={inputClass(!!e.address)} aria-invalid={!!e.address || undefined} />
        </FieldShell>
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField id="city" label="City" required={false} defaultValue={v.city} error={e.city} />
          <SelectField id="stateCode" label="State" value={stateCode} onChange={(ev) => setStateCode(ev.target.value)} placeholder="Choose" options={STATES.map(([c, n]) => ({ value: c, label: `${n} (${c})` }))} error={e.stateCode} />
          <TextField id="pincode" label="PIN code" required={false} defaultValue={v.pincode} inputMode="numeric" maxLength={6} error={e.pincode} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField id="email" label="Email" required={false} type="email" defaultValue={v.email} error={e.email} hint="Customers' replies to invoice emails come here." />
          <TextField id="phone" label="Phone" required={false} type="tel" defaultValue={v.phone} error={e.phone} />
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-4">
        <legend className="t-h3 mb-3 text-text-primary">Invoice look</legend>
        <div className="flex flex-col gap-3">
          {logoUrl && !removeLogo && (
            <div className="flex items-center gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={logoUrl} alt="Current logo" className="h-14 max-w-[140px] rounded-ds-sm border border-border-default bg-white object-contain p-1" />
              <Button type="button" variant="secondary" onClick={() => setRemoveLogo(true)}>Remove logo</Button>
            </div>
          )}
          <input type="hidden" name="removeLogo" value={removeLogo ? "1" : ""} />
          <UploadTile label={logoUrl && !removeLogo ? "Replace logo" : "Logo"} hint="JPG or PNG · up to 5 MB · shown at the top of each invoice" accept="image/jpeg,image/png" purpose="business_logo" name="logoDoc" />
        </div>
        <div role="radiogroup" aria-label="Invoice colour" className="flex flex-col gap-2">
          <p className="t-label-m text-text-primary">Colour</p>
          <div className="flex flex-wrap gap-2">
            {Object.entries(ACCENTS).map(([k, a]) => (
              <label key={k} className={cx("t-label-m flex cursor-pointer items-center gap-2 rounded-full border py-1.5 pl-1.5 pr-3", accent === k ? "border-text-accent bg-bg-accent-soft" : "border-border-default")}>
                <input type="radio" name="accent" value={k} checked={accent === k} onChange={() => setAccent(k)} className="sr-only" />
                <span className="size-6 rounded-full" style={{ background: a.hex, boxShadow: k === "becci" ? "inset 0 -6px 0 #C6A15B" : undefined }} aria-hidden />{a.label}
              </label>
            ))}
          </div>
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-4">
        <legend className="t-h3 mb-3 text-text-primary">Numbering and due date</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField id="prefix" label="Invoice number prefix" defaultValue={v.prefix} maxLength={5} autoCapitalize="characters" error={e.prefix}
            hint={`Numbers run per financial year, like ${(v.prefix || "INV").toUpperCase()}/26-27/0001.`} />
          <TextField id="creditPrefix" label="Credit note number prefix" defaultValue={v.creditPrefix || "CN"} maxLength={5} autoCapitalize="characters" error={e.creditPrefix}
            hint={`Credit notes have their own series, like ${(v.creditPrefix || "CN").toUpperCase()}/26-27/0001.`} />
          <TextField id="quotePrefix" label="Quotation number prefix" defaultValue={v.quotePrefix || "QT"} maxLength={5} autoCapitalize="characters" error={e.quotePrefix}
            hint={`Quotations have their own series, like ${(v.quotePrefix || "QT").toUpperCase()}/26-27/0001.`} />
          <TextField id="dueDays" label="Payment due after (days)" type="number" min={0} max={365} defaultValue={v.dueDays} error={e.dueDays} />
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-4">
        <legend className="t-h3 mb-1 text-text-primary">Payment details</legend>
        <p className="t-body-s -mt-2 mb-1 text-text-secondary">Printed on invoices so customers can pay you directly. BECCI never collects these payments.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField id="bankName" label="Bank name" required={false} defaultValue={v.bankName} error={e.bankName} />
          <TextField id="bankAccount" label="Account number" required={false} inputMode="numeric" defaultValue={v.bankAccount} error={e.bankAccount} />
          <TextField id="bankIfsc" label="IFSC" required={false} maxLength={11} autoCapitalize="characters" defaultValue={v.bankIfsc} error={e.bankIfsc} />
          <TextField id="upiId" label="UPI ID" required={false} defaultValue={v.upiId} error={e.upiId} hint="For example yourname@okhdfcbank. Your invoices and payment links show a scan-to-pay QR for this ID; money goes straight to you." />
        </div>
        <FieldShell id="terms" label="Default terms and conditions" required={false} error={e.terms} hint="Added to new invoices. You can change them on each invoice.">
          <textarea id="terms" name="terms" rows={3} maxLength={1000} defaultValue={v.terms} className={inputClass(!!e.terms)} />
        </FieldShell>
      </fieldset>
    </>
  );
}
