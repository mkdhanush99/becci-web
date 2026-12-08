"use client";
// G1 · Add your business. Optional first: fill from a registration — Udyam, GSTIN or CIN looked up with the issuing register
// through IDSPay on the server. A found record fills the name and, on save, the number, constitution and year.
// Anything other than "found" is shown as not a verification result, and the member types the details instead.
import { useActionState, useState, useTransition } from "react";
import { Alert, Button, Icon, TextField, cx } from "@/design/ui";
import { Radio } from "@/design/interactive";
import { KINDS } from "@/lib/business";
import { BizFrame, panel } from "../BizFrame";
import { createBusiness, lookupBusiness, type FormState, type LookupSource, type LookupView } from "../actions";

const SOURCES: { key: LookupSource; label: string; hint: string; example: string }[] = [
  { key: "udyam", label: "Udyam", hint: "Udyam Registration Number", example: "UDYAM-TS-02-0012345" },
  { key: "gst", label: "GSTIN", hint: "15-character GSTIN", example: "36ABCDE1234F1Z5" },
  { key: "cin", label: "CIN", hint: "21-character company CIN", example: "U15400TG2019PTC123456" },
];
const SOURCE_NAME: Record<LookupSource, string> = { udyam: "Udyam register", gst: "GST register", cin: "Ministry of Corporate Affairs register" };

export function NewBusinessForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(createBusiness, null);
  const e = state?.errors ?? {};
  const [name, setName] = useState(state?.values?.name ?? "");
  const [source, setSource] = useState<LookupSource>("udyam");
  const [num, setNum] = useState("");
  const [res, setRes] = useState<LookupView | null>(null);
  const [looking, look] = useTransition();
  const src = SOURCES.find((s) => s.key === source)!;

  const fetchDetails = () => look(async () => {
    const r = await lookupBusiness(source, num);
    setRes(r);
    if (r.verified && r.name) setName(r.name);
  });

  return (
    <BizFrame crumb="Businesses / New" title="Add your business" lead="Fill from your Udyam, GSTIN or CIN, or type the name yourself." mobileTitle="New business"
      formId="biz-new" pending={pending} mobileLabel="Create and continue">
      <div className="flex flex-col gap-6">
        {/* Fill from a registration (optional) */}
        <section className={panel} data-kyb-lookup>
          <div className="flex flex-col gap-1">
            <h2 className="t-h4 text-text-primary">Fill from your registration</h2>
            <p className="t-body-s text-text-secondary">Optional. We look the number up with the issuing register and fill in what it returns. You can edit anything after.</p>
          </div>
          <div className="flex gap-1 rounded-full bg-bg-muted p-1" role="tablist" aria-label="Registration type">
            {SOURCES.map((s) => (
              <button key={s.key} type="button" role="tab" aria-selected={source === s.key} onClick={() => { setSource(s.key); setRes(null); setNum(""); }}
                className={cx("ds-motion t-label-m h-10 flex-1 rounded-full", source === s.key ? "bg-bg-surface text-action-primary shadow-sm" : "text-text-secondary hover:text-text-primary")}>{s.label}</button>
            ))}
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <TextField id="lookupNumber" required={false} label={src.hint} hint={`For example ${src.example}`} value={num} maxLength={40} autoCapitalize="characters" className="flex-1"
              onChange={(ev) => { setNum(ev.target.value.toUpperCase()); setRes(null); }}
              onKeyDown={(ev) => { if (ev.key === "Enter") { ev.preventDefault(); if (num.trim() && !looking) fetchDetails(); } }} />
            <Button type="button" variant="secondary" icon={looking ? undefined : "search"} disabled={!num.trim() || looking} onClick={fetchDetails} className="sm:mb-7">
              {looking ? "Fetching…" : "Fetch details"}
            </Button>
          </div>
          {res && (res.verified ? (
            <div className="flex flex-col gap-3 rounded-ds-lg border border-status-success/30 bg-status-success-bg p-4" data-lookup-result="verified">
              <p className="t-label-m flex items-center gap-2 text-status-success"><Icon name="check-circle" size={18} />Found with the {SOURCE_NAME[source]}</p>
              <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
                {res.fields.map(([k, v]) => <div key={k} className="flex min-w-0 flex-col"><dt className="t-caption text-text-secondary">{k}</dt><dd className="t-body-s break-words text-text-primary">{v}</dd></div>)}
              </dl>
              <p className="t-caption text-text-secondary">The name is filled in below. The number is saved privately with this business. A BECCI “Verified” badge still needs a verification request.</p>
            </div>
          ) : (
            <Alert tone={res.status === "not_verified" ? "warning" : "info"} title={res.status === "not_verified" ? "No record found" : "This is not a verification result"}>
              <span data-lookup-result={res.status}>{res.message} You can type the details yourself below.</span>
            </Alert>
          ))}
        </section>

        <form id="biz-new" action={action} className={panel} noValidate>
          {Object.keys(e).length > 1 && <Alert tone="error" title={`${Object.keys(e).length} things need your attention`}>{Object.values(e).join(" ")}</Alert>}
          {res?.verified && res.id && <input type="hidden" name="lookupId" value={res.id} />}
          <TextField id="name" label="Business / enterprise name" hint="As registered, or as customers know it." error={e.name} maxLength={120} autoComplete="organization"
            value={name} onChange={(ev) => setName(ev.target.value)} />
          <fieldset className="flex flex-col gap-1">
            <legend className="t-label-m mb-3 text-text-primary">What kind of business is it?</legend>
            {KINDS.map((k) => <Radio key={k.value} name="kind" value={k.value} label={k.label} defaultChecked={(state?.values?.kind ?? KINDS[0].value) === k.value} />)}
            {e.kind && <p className="t-caption flex items-center gap-1 text-status-error"><Icon name="alert-circle" size={16} />{e.kind}</p>}
          </fieldset>
        </form>
      </div>
    </BizFrame>
  );
}
