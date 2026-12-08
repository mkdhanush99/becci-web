"use client";
// Figma 05 · A2 Basic registration (steps 1–3) + A2-R Review and consent.
// Step 1 (8:74) You · Step 2 (8:191) Contact, with error summary · Step 3 (9:498) Where you live, community search
// with inline results · A2-R (8:286). Draft is kept on this device only until the code is confirmed.
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Alert, Button, FieldShell, Icon, SelectField, TextField, TrustNote, inputClass, cx } from "@/design/ui";
import { Checkbox, Radio, UploadTile } from "@/design/interactive";
import { FlowActions, FlowColumn, FlowTopBar } from "@/design/flow";
import { DISTRICTS, INDIAN_STATES } from "@/lib/regform";
import { fmtMobile } from "@/lib/bdp";
import { submitRegistration, validateRegistration, type FieldErrors, type RegValues } from "../actions";
import { startRegistrationDigilocker } from "../digilocker/actions";

const DRAFT = "bdp-registration-draft-v1";
const STEP_META = [
  { overline: "Step 1 of 3 · You", title: "Tell us about yourself", lead: "Use your name as it appears on official documents." },
  { overline: "Step 2 of 3 · Contact", title: "How can BECCI reach you?", lead: "" },
  { overline: "Step 3 of 3 · Where you live", title: "Where do you live?", lead: "Used for BECCI programmes in your area. Your address stays private." },
  { overline: "Review", title: "Check your details", lead: "We’ll send a code to your mobile next." },
];
const STATE_CODE: Record<string, string> = { Telangana: "TG", "Andhra Pradesh": "AP" };

const DL_ERROR: Record<string, string> = {
  consent: "Tick the consent box to continue to DigiLocker.",
  limit: "DigiLocker has been tried too many times from this connection. Fill the form below, or try again later.",
  start: "DigiLocker could not be opened right now. Fill the form below, or try again later.",
  config: "DigiLocker is not available yet. Please fill the form below.",
  fetch: "We could not get your details from DigiLocker (it may have been cancelled). Fill the form below, or try again.",
  missing: "Your DigiLocker session expired. Try again, or fill the form below.",
};

export default function RegistrationWizard({ prefill = null, dlError = null }: { prefill?: Record<string, string> | null; dlError?: string | null }) {
  const [step, setStep] = useState(0);
  const [v, setV] = useState<RegValues>({ regType: "INDIVIDUAL", parentType: "Father" });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState("");
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const summaryRef = useRef<HTMLDivElement>(null);

  const [filled, setFilled] = useState(0);
  useEffect(() => {
    let draft: { v?: RegValues; step?: number } | null = null;
    try { draft = JSON.parse(localStorage.getItem(DRAFT) || "null"); } catch {}
    if (prefill && Object.keys(prefill).length) {
      // DigiLocker values replace the matching fields; everything else typed so far is kept. Start again at step 1 to review.
      setV((p) => ({ ...p, ...(draft?.v ?? {}), ...prefill }));
      setFilled(Object.keys(prefill).length);
      setStep(0);
      window.history.replaceState(null, "", "/register/details");
    } else if (draft?.v) { setV(draft.v); setStep(dlError ? 0 : Math.min(draft.step ?? 0, 3)); } // a DigiLocker message shows on step 1
  }, [prefill, dlError]);
  useEffect(() => {
    try { localStorage.setItem(DRAFT, JSON.stringify({ v, step })); setSaved(true); } catch {}
  }, [v, step]);

  const set = (k: string) => (val: string) => { setV((p) => ({ ...p, [k]: val })); if (errors[k]) setErrors((e) => { const n = { ...e }; delete n[k]; return n; }); };
  const on = (k: string) => (e: { target: { value: string } }) => set(k)(e.target.value);
  const go = (n: number) => { setStep(n); setErrors({}); setFormError(""); window.scrollTo({ top: 0, behavior: "smooth" }); };

  async function next() {
    const e = await validateRegistration(v, (step + 1) as 1 | 2 | 3);
    if (Object.keys(e).length) { setErrors(e); requestAnimationFrame(() => summaryRef.current?.focus()); return; }
    go(step + 1);
  }
  function send() {
    setFormError("");
    start(async () => {
      const r = await submitRegistration(v);
      if (r?.errors) {
        setErrors(r.errors);
        const k = Object.keys(r.errors);
        const target = k.some((x) => ["regType", "firstName", "lastName", "parentName", "dob", "gender", "businessName", "designation"].includes(x)) ? 0
          : k.some((x) => ["mobile", "email"].includes(x)) ? 1 : k.some((x) => !x.startsWith("consent")) ? 2 : 3;
        if (target !== 3) setStep(target);
        requestAnimationFrame(() => summaryRef.current?.focus());
      } else if (r?.error) setFormError(r.error);
      else try { localStorage.removeItem(DRAFT); } catch {}
    });
  }

  const errList = Object.values(errors);
  const meta = STEP_META[step];
  return (
    <div className="bdp min-h-screen">
      <FlowTopBar phase={1} mobileTitle={step < 3 ? `Step ${step + 1} of 3` : "Review"} progress={((step + 1) / 4) * 100}
        onBack={step > 0 ? () => go(step - 1) : undefined} backHref="/register" onSave={() => { setSaved(true); window.location.href = "/register"; }} />
      <FlowColumn overline={meta.overline} title={meta.title} lead={meta.lead || undefined}>
        {errList.length > 0 && (
          <div ref={summaryRef} tabIndex={-1} role="alert" className="flex flex-col gap-2 rounded-ds-md border border-status-error bg-status-error-bg px-4 py-3 outline-none">
            <p className="t-body-m-strong flex items-center gap-2 text-text-primary"><Icon name="alert-circle" size={20} className="text-status-error" />{errList.length === 1 ? "1 thing needs your attention" : `${errList.length} things need your attention`}</p>
            <ul className="t-body-s flex flex-col gap-1 text-status-error">{errList.map((m) => <li key={m}>· {m.replace(/\.$/, "")}</li>)}</ul>
          </div>
        )}
        {formError && <Alert tone="error" title="We couldn’t send the code">{formError}</Alert>}

        {step === 0 && filled > 0 && (
          <Alert tone="success" title="Filled from DigiLocker">{filled} fields were filled from your DigiLocker record. Check them on each step and correct anything that is wrong.</Alert>
        )}
        {step === 0 && dlError && !filled && <Alert tone="warning" title="DigiLocker">{DL_ERROR[dlError]}</Alert>}
        {step === 0 && !filled && (
          <form action={startRegistrationDigilocker} data-digilocker className="flex flex-col gap-4 rounded-ds-lg border border-border-default bg-bg-surface p-4 md:flex-row md:items-center md:gap-6 md:p-6">
            <div className="flex flex-1 flex-col gap-2">
              <p className="t-body-m-strong text-text-primary">Fill this form with DigiLocker</p>
              <p className="t-body-s text-text-secondary">Sign in to DigiLocker and we fill in your name, parent’s name, date of birth, gender and address. Optional — you can type everything instead.</p>
              <Checkbox name="dlConsent" required label="I agree to share my name, date of birth, gender, parent’s name and address from DigiLocker with BECCI for this registration. BECCI does not receive or store my Aadhaar number or documents." />
            </div>
            <Button type="submit" variant="secondary" className="shrink-0">Continue with DigiLocker</Button>
          </form>
        )}
        {step === 0 && (
          <section className="flex flex-col gap-6 rounded-ds-lg border border-border-default bg-bg-surface p-4 md:p-8">
            <fieldset className="flex flex-col gap-3">
              <legend className="t-label-m mb-3 text-text-primary">Registering as</legend>
              <div className="flex flex-wrap gap-x-6">
                <Radio name="regType" value="INDIVIDUAL" label="An individual" checked={v.regType === "INDIVIDUAL"} onChange={set("regType")} />
                <Radio name="regType" value="BUSINESS" label="A business (authorised representative)" checked={v.regType === "BUSINESS"} onChange={set("regType")} />
              </div>
            </fieldset>
            {v.regType === "BUSINESS" && (
              <div className="grid gap-4 md:grid-cols-2">
                <TextField id="businessName" label="Business name" value={v.businessName ?? ""} onChange={on("businessName")} error={errors.businessName} autoComplete="organization" />
                <TextField id="designation" label="Your role in the business" hint="e.g. Proprietor, Partner, Director" value={v.designation ?? ""} onChange={on("designation")} error={errors.designation} autoComplete="organization-title" />
              </div>
            )}
            <div className="grid gap-4 md:grid-cols-3">
              <TextField id="firstName" label="First name" value={v.firstName ?? ""} onChange={on("firstName")} error={errors.firstName} autoComplete="given-name" />
              <TextField id="middleName" label="Middle name" required={false} value={v.middleName ?? ""} onChange={on("middleName")} autoComplete="additional-name" />
              <TextField id="lastName" label="Last name" value={v.lastName ?? ""} onChange={on("lastName")} error={errors.lastName} autoComplete="family-name" />
            </div>
            <fieldset className="flex flex-col gap-3">
              <legend className="t-label-m mb-3 text-text-primary">Parent’s name</legend>
              <div className="flex gap-6">
                <Radio name="parentType" value="Father" label="Father" checked={v.parentType !== "Mother"} onChange={set("parentType")} />
                <Radio name="parentType" value="Mother" label="Mother" checked={v.parentType === "Mother"} onChange={set("parentType")} />
              </div>
              <TextField id="parentName" label={v.parentType === "Mother" ? "Mother’s name" : "Father’s name"} value={v.parentName ?? ""} onChange={on("parentName")} error={errors.parentName} />
            </fieldset>
            <div className="grid gap-4 md:grid-cols-2">
              <TextField id="dob" type="date" label="Date of birth" hint="Never shown on your Passport." value={v.dob ?? ""} onChange={on("dob")} error={errors.dob} autoComplete="bday" max={new Date().toISOString().slice(0, 10)} />
              <SelectField id="gender" label="Gender" placeholder="Select" options={["Female", "Male", "Other", "Prefer not to say"]} value={v.gender ?? ""} onChange={on("gender")} error={errors.gender} />
            </div>
            <p className="t-caption flex items-center gap-2 text-text-secondary"><Icon name="lock" size={16} />Date of birth and parent’s name are private. They are never shown on your Passport.</p>
          </section>
        )}

        {step === 1 && (
          <section className="flex flex-col gap-6 rounded-ds-lg border border-border-default bg-bg-surface p-4 md:p-8">
            <FieldShell id="mobile" label="Mobile number" error={errors.mobile}>
              <div className={cx(inputClass(!!errors.mobile), "flex items-center gap-2 focus-within:border-2 focus-within:border-border-focus focus-within:px-[15px]")}>
                <span className="text-text-primary">+91</span>
                <input id="mobile" name="mobile" inputMode="numeric" autoComplete="tel-national" maxLength={10} value={v.mobile ?? ""} aria-invalid={!!errors.mobile || undefined}
                  onChange={(e) => set("mobile")(e.target.value.replace(/\D/g, "").slice(0, 10))} className="flex-1 bg-transparent outline-none" />
              </div>
            </FieldShell>
            <TextField id="email" type="email" label="Email" value={v.email ?? ""} onChange={on("email")} error={errors.email} autoComplete="email" />
            <div className="flex items-start gap-3 rounded-ds-md bg-bg-subtle p-4">
              <Icon name="lock" size={20} className="mt-0.5 text-text-secondary" />
              <div className="t-body-s flex flex-col gap-1"><p className="font-medium text-text-primary">Your mobile and email are private by default</p><p className="text-text-secondary">People who view your Passport contact you through BECCI. You can change this later in Privacy.</p></div>
            </div>
          </section>
        )}

        {step === 2 && (
          <>
            <section className="flex flex-col gap-6 rounded-ds-lg border border-border-default bg-bg-surface p-4 md:p-8">
              <div className="grid gap-4 md:grid-cols-2">
                <SelectField id="state" label="State" placeholder="Select state" options={INDIAN_STATES} value={v.state ?? ""} onChange={(e) => { set("state")(e.target.value); set("district")(""); set("communityId")(""); set("communityName")(""); }} error={errors.state} />
                {DISTRICTS[v.state ?? ""]
                  ? <SelectField id="district" label="District" placeholder="Select district" hint="Districts update when you change state." options={DISTRICTS[v.state]} value={v.district ?? ""} onChange={on("district")} error={errors.district} />
                  : <TextField id="district" label="District" value={v.district ?? ""} onChange={on("district")} error={errors.district} disabled={!v.state} />}
              </div>
              <TextField id="address1" label="House number and street" value={v.address1 ?? ""} onChange={on("address1")} error={errors.address1} autoComplete="address-line1" />
              <TextField id="address2" label="Area or landmark" required={false} value={v.address2 ?? ""} onChange={on("address2")} autoComplete="address-line2" />
              <div className="grid gap-4 md:grid-cols-2">
                <TextField id="city" label="City, town or village" value={v.city ?? ""} onChange={on("city")} error={errors.city} autoComplete="address-level2" />
                <TextField id="pincode" label="PIN code" inputMode="numeric" maxLength={6} value={v.pincode ?? ""} onChange={(e) => set("pincode")(e.target.value.replace(/\D/g, "").slice(0, 6))} error={errors.pincode} autoComplete="postal-code" />
              </div>
              <CommunitySearch state={v.state ?? ""} value={{ id: v.communityId ?? "", name: v.communityName ?? "", other: v.communityOther ?? "" }}
                onPick={(id, name) => { set("communityId")(id); set("communityName")(name); }} onOther={set("communityOther")} error={errors.communityId || errors.communityOther} />
              <p className="t-caption text-text-secondary">Declared, not verified. Never shown on your Passport.</p>
            </section>
            <section className="flex flex-col gap-4 rounded-ds-lg border border-border-default bg-bg-surface p-4 md:p-8">
              <div className="flex flex-col gap-1"><h2 className="t-h3 text-text-primary">Documents for membership review</h2><p className="t-body-s text-text-secondary">Seen only by authorised BECCI verification officers. Never shown on your Passport.</p></div>
              <div className="grid gap-4 md:grid-cols-2">
                {v.regType === "BUSINESS"
                  ? <DocTile label="Business proof or authorisation letter" purpose="business_authorisation" k="authorisationDoc" v={v} set={set} error={errors.authorisationDoc} />
                  : <DocTile label="Aadhaar document" purpose="aadhaar" k="aadhaarDoc" v={v} set={set} error={errors.aadhaarDoc} />}
                <DocTile label="Community certificate" purpose="community_certificate" k="communityDoc" v={v} set={set} error={errors.communityDoc} />
              </div>
              <TrustNote>We use these documents only to review your membership. We do not connect to UIDAI or store your Aadhaar number. You can ask us to delete them after review.</TrustNote>
            </section>
          </>
        )}

        {step === 3 && <Review v={v} edit={go} errors={errors} set={set} />}

        <FlowActions
          back={step === 0 ? <a href="/register" className="t-label-m inline-flex min-h-12 items-center rounded-ds-md border border-border-strong bg-bg-surface px-6 hover:bg-bg-muted">Back</a> : <Button variant="secondary" onClick={() => go(step - 1)}>Back</Button>}
          note={saved ? "Saved on this device" : undefined}
          primary={step < 3 ? <Button icon="arrow-right" onClick={next}>Continue</Button> : <Button icon="arrow-right" onClick={send} disabled={pending}>{pending ? "Sending…" : "Send code"}</Button>}
        />
      </FlowColumn>
    </div>
  );
}

function DocTile({ label, purpose, k, v, set, error }: { label: string; purpose: string; k: string; v: RegValues; set: (k: string) => (x: string) => void; error?: string }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex"><span className="t-label-m flex-1 text-text-primary">{label}</span><span className="t-caption text-text-secondary">Required</span></div>
      <UploadTile label={v[k] ? "Uploaded — tap to replace" : "Upload file"} purpose={purpose} name={k} onUploaded={set(k)} />
      {error && <p className="t-caption flex items-center gap-1 text-status-error"><Icon name="alert-circle" size={16} />{error}</p>}
    </div>
  );
}

/* Field Kind=Search with inline results (no sticky overlap) */
function CommunitySearch({ state, value, onPick, onOther, error }: { state: string; value: { id: string; name: string; other: string }; onPick: (id: string, name: string) => void; onOther: (s: string) => void; error?: string }) {
  const [q, setQ] = useState(value.name);
  const [rows, setRows] = useState<{ id: number; name: string; badge: string }[]>([]);
  const [open, setOpen] = useState(false);
  const code = STATE_CODE[state];
  useEffect(() => {
    if (!open || q.trim().length < 3 || !code) { setRows([]); return; }
    const t = setTimeout(() => fetch(`/api/communities?state=${code}&q=${encodeURIComponent(q)}`).then((r) => r.json()).then(setRows).catch(() => setRows([])), 200);
    return () => clearTimeout(t);
  }, [q, code, open]);
  const results = useMemo(() => rows.slice(0, 6), [rows]);
  return (
    <div className="flex flex-col gap-2">
      <FieldShell id="community" label="Community" error={error} hint={value.id && value.id !== "other" ? undefined : "Type to search. If yours is not listed, choose Others."}>
        <div className={cx(inputClass(!!error), "flex items-center gap-2 focus-within:border-2 focus-within:border-border-focus focus-within:px-[15px]")}>
          <Icon name="search" size={20} className="text-text-tertiary" />
          <input id="community" role="combobox" aria-expanded={open && (results.length > 0 || q.length >= 3)} aria-controls="community-results" autoComplete="off"
            placeholder={state ? "Search communities…" : "Choose your state first"} disabled={!state} value={q}
            onChange={(e) => { setQ(e.target.value); setOpen(true); if (value.id) onPick("", ""); }} onFocus={() => setOpen(true)} className="flex-1 bg-transparent outline-none placeholder:text-text-tertiary" />
          {value.id && value.id !== "other" && <Icon name="check-circle" size={20} className="text-status-success" />}
        </div>
      </FieldShell>
      {open && q.trim().length >= 3 && !value.id && (
        <ul id="community-results" role="listbox" className="elev-overlay flex flex-col rounded-ds-lg border border-border-default bg-bg-surface py-2">
          {results.map((r) => (
            <li key={r.id} role="option" aria-selected={false}>
              <button type="button" onClick={() => { onPick(String(r.id), r.name); setQ(r.name); setOpen(false); }} className="ds-motion flex w-full flex-col px-4 py-3 text-left hover:bg-bg-subtle">
                <span className="t-body-m text-text-primary">{r.name}</span><span className="t-caption text-text-secondary">{r.badge}</span>
              </button>
            </li>
          ))}
          <li role="option" aria-selected={false}>
            <button type="button" onClick={() => { onPick("other", "Others"); setOpen(false); }} className="ds-motion flex w-full flex-col px-4 py-3 text-left hover:bg-bg-subtle">
              <span className="t-body-m text-text-primary">Others — type your community</span><span className="t-caption text-text-secondary">Not listed? Enter it as declared</span>
            </button>
          </li>
        </ul>
      )}
      {value.id === "other" && <TextField id="communityOther" label="Your community, as declared" value={value.other} onChange={(e) => onOther(e.target.value)} />}
    </div>
  );
}

function Review({ v, edit, errors, set }: { v: RegValues; edit: (n: number) => void; errors: FieldErrors; set: (k: string) => (x: string) => void }) {
  const dob = v.dob ? new Date(`${v.dob}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "";
  const addrLines = [v.address1, v.address2, v.city, v.pincode].filter(Boolean).length;
  const rows: [string, string, number][] = [
    ...(v.regType === "BUSINESS" ? [["Business", `${v.businessName} · ${v.designation}`, 0] as [string, string, number]] : []),
    ["Name", [v.firstName, v.middleName, v.lastName].filter(Boolean).join(" "), 0],
    [v.parentType === "Mother" ? "Mother’s name" : "Father’s name", v.parentName ?? "", 0],
    ["Date of birth", dob, 0], ["Gender", v.gender ?? "", 0],
    ["Mobile", v.mobile ? fmtMobile(v.mobile) : "", 1], ["Email", v.email ?? "", 1],
    ["State · District", [v.state, v.district].filter(Boolean).join(" · "), 2],
    ["Address", `Private — ${addrLines} lines`, 2], ["Community", "Declared · Private", 2], ["Documents", "Uploaded · Private", 2],
  ];
  return (
    <>
      <dl className="rounded-ds-lg border border-border-default bg-bg-surface px-4 py-2 md:px-6">
        {rows.map(([k, val, s]) => (
          <div key={k} className="flex items-center gap-4 border-b border-border-subtle py-3 last:border-0">
            <dt className="t-body-s w-28 shrink-0 text-text-secondary md:w-[120px]">{k}</dt>
            <dd className="t-body-m min-w-0 flex-1 break-words text-text-primary">{val}</dd>
            <button type="button" onClick={() => edit(s)} className="t-label-m text-text-accent hover:underline" aria-label={`Edit ${k}`}>Edit</button>
          </div>
        ))}
      </dl>
      <section className="flex flex-col gap-1 rounded-ds-lg border border-border-default bg-bg-surface p-4 md:p-6">
        <Checkbox name="consentTerms" label="I agree to the BECCI Digital Passport Terms of use (v1.0)" checked={v.consentTerms === "on"} onChange={(c) => set("consentTerms")(c ? "on" : "")} />
        {errors.consentTerms && <p className="t-caption -mt-1 mb-1 flex items-center gap-1 pl-8 text-status-error"><Icon name="alert-circle" size={16} />{errors.consentTerms}</p>}
        <Checkbox name="consentPrivacy" label="I have read the Privacy notice (v1.0) and consent to BECCI processing my details for registration and membership review" checked={v.consentPrivacy === "on"} onChange={(c) => set("consentPrivacy")(c ? "on" : "")} />
        {errors.consentPrivacy && <p className="t-caption -mt-1 mb-1 flex items-center gap-1 pl-8 text-status-error"><Icon name="alert-circle" size={16} />{errors.consentPrivacy}</p>}
        <Checkbox name="consentComms" label="Send me BECCI programme updates (optional)" checked={v.consentComms === "on"} onChange={(c) => set("consentComms")(c ? "on" : "")} />
        <p className="t-caption pt-3 text-text-secondary">Your community is recorded as a declaration for eligibility purposes. It is not verified and is never shown on your Passport.</p>
      </section>
    </>
  );
}
