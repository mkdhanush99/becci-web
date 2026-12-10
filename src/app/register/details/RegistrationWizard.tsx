"use client";
// Step 1 of the member journey — basic registration, one screen at a time:
// personal details → address → caste → profession → mobile and email, then the 6-digit code (step 2).
// Age comes from the date of birth. State drives the District list and the Caste list; District reveals three address
// lines; "Others" asks for the caste as declared. Email is optional; everything else is required.
// The draft is kept on this device only until the code is confirmed; it never holds a code or token.
import Link from "next/link";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { Alert, FieldShell, Icon, SelectField, TextField, inputClass, cx } from "@/design/ui";
import { JoinShell, pillOutline, pillPrimary } from "@/components/JoinShell";
import { Checkbox } from "@/design/interactive";
import { CommunityPicker } from "@/components/CommunityPicker";
import { ROLES } from "@/lib/bdp";
import { DISTRICTS, INDIAN_STATES, ageOf } from "@/lib/regform";
import { submitRegistration, validateRegistration, type FieldErrors, type RegValues } from "../actions";

const DRAFT = "bdp-registration-draft-v3";
const GENDERS = ["Male", "Female", "Transgender", "Prefer not to disclose"];
const SCREENS = [
  { key: "personal", label: "Personal details", title: "About you", lead: "Your name as you’d like it on your membership, and your date of birth." },
  { key: "address", label: "Address", title: "Your address", lead: "Choose your state and district, then enter your address. It stays private." },
  { key: "caste", label: "Caste", title: "Your caste", lead: "Recorded as declared for BECCI. It is never shown publicly." },
  { key: "profession", label: "Profession", title: "What do you do?", lead: "Your next questions depend on this. You can add more roles later." },
  { key: "contact", label: "Mobile and email", title: "Your mobile and email", lead: "We’ll send a 6-digit code to your mobile to confirm it. Email is optional." },
] as const;
const LAST = SCREENS.length - 1;
// Which screen shows each field, so a server error opens the right one.
const FIELD_STEP: Record<string, number> = { fullName: 0, dob: 0, gender: 0, state: 1, district: 1, addressLine1: 1, addressLine2: 1, addressLine3: 1, communityId: 2, profession: 3, mobile: 4, email: 4 };
const today = () => new Date().toISOString().slice(0, 10);

export default function RegistrationWizard() {
  const [step, setStep] = useState(0);
  const [v, setV] = useState<RegValues>({ consentTerms: "on" });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState("");
  const [pending, start] = useTransition();
  const head = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);

  useEffect(() => {
    try {
      localStorage.removeItem("bdp-registration-draft-v2");
      const d = JSON.parse(localStorage.getItem(DRAFT) || "null") as { v?: RegValues; step?: number } | null;
      if (d?.v) { setV({ consentTerms: "on", ...d.v }); setStep(Math.min(d.step ?? 0, LAST)); }
    } catch {}
  }, []);
  useEffect(() => { try { localStorage.setItem(DRAFT, JSON.stringify({ v, step })); } catch {} }, [v, step]);
  useEffect(() => { if (first.current) { first.current = false; return; } head.current?.focus(); }, [step]);

  const clearErr = (...ks: string[]) => setErrors((e) => { const n = { ...e }; ks.forEach((k) => delete n[k]); return n; });
  const set = (patch: RegValues) => { setV((p) => ({ ...p, ...patch })); clearErr(...Object.keys(patch)); };
  const go = (n: number) => { setStep(n); setErrors({}); setFormError(""); };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    const errs = await validateRegistration(v, (step + 1) as 1 | 2 | 3 | 4 | 5);
    if (Object.keys(errs).length) { setErrors(errs); return; }
    if (step < LAST) return go(step + 1);
    setFormError("");
    // The draft is cleared before the code is sent (a successful send navigates away) and restored on any error.
    try { localStorage.removeItem(DRAFT); } catch {}
    start(async () => {
      const r = await submitRegistration(v);
      if (r) try { localStorage.setItem(DRAFT, JSON.stringify({ v, step })); } catch {}
      if (r?.errors) {
        setErrors(r.errors);
        const at = Math.min(...Object.keys(r.errors).map((k) => FIELD_STEP[k] ?? LAST));
        setStep(at);
      } else if (r?.error) setFormError(r.error);
    });
  }

  const s = SCREENS[step];
  const age = v.dob ? ageOf(v.dob) : null;
  const districts = DISTRICTS[v.state ?? ""];
  const showLines = !!(v.district ?? "").trim();
  return (
    <JoinShell tag="Registration" title="Register with" accent="BECCI." headerLink={{ href: "/sign-in", label: "Sign in" }}
      lead="Five short screens, then a 6-digit code to your mobile. Registering is free and is separate from BECCI membership, which you can apply for later."
      aside={
          <ol className="mt-2 hidden max-w-[420px] flex-col lg:flex" aria-label="Registration steps">
            {SCREENS.map((x, i) => (
              <li key={x.key} className={cx("flex items-center gap-4 border-t border-border-default py-4 last:border-b", i === step ? "text-action-primary" : "text-text-secondary")}>
                <span className={cx("flex size-8 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold",
                  i < step ? "bg-action-primary text-text-on-inverse" : i === step ? "border-2 border-signature-gold text-action-primary" : "border border-border-strong")}>
                  {i < step ? <Icon name="check" size={16} /> : i + 1}
                </span>
                <span className={cx("text-[15px]", i === step && "font-semibold")}>{x.label}</span>
                {i === LAST && <span className="ml-auto text-[12px] text-text-tertiary">then a 6-digit code</span>}
              </li>
            ))}
          </ol>
      }>
          <div className="mb-6 flex items-center gap-3">
            <span className="text-[12px] font-semibold uppercase tracking-[0.12em] text-text-secondary">Step {step + 1} of {SCREENS.length}</span>
            <span className="flex flex-1 gap-1.5" aria-hidden>
              {SCREENS.map((x, i) => <span key={x.key} className={cx("h-1 flex-1 rounded-full", i <= step ? "bg-signature-gold" : "bg-bg-muted")} />)}
            </span>
          </div>
          <h2 ref={head} tabIndex={-1} className="text-[26px] font-medium leading-tight tracking-[-0.01em] text-action-primary outline-none md:text-[30px]">{s.title}</h2>
          <p className="mt-2 text-[15px] text-text-secondary">{s.lead}</p>

          <form onSubmit={submit} noValidate className="mt-7 flex flex-col gap-6" data-reg-step={s.key}>
            {formError && <Alert tone="error" title="We couldn’t send the code">{formError}</Alert>}

            {s.key === "personal" && (
              <div className="flex flex-col gap-5">
                <TextField id="fullName" label="Full name" autoComplete="name" autoCapitalize="words" value={v.fullName ?? ""} error={errors.fullName}
                  onChange={(e) => set({ fullName: e.target.value })} className="[&_input]:h-14 [&_input]:text-lg" />
                <div className="grid grid-cols-[minmax(0,1fr)_96px] gap-3">
                  <TextField id="dob" label="Date of birth" type="date" autoComplete="bday" max={today()} min="1900-01-01" value={v.dob ?? ""} error={errors.dob}
                    onChange={(e) => set({ dob: e.target.value })} className="[&_input]:h-14" />
                  <div className="flex flex-col gap-2">
                    <span id="age-label" className="t-label-m text-text-primary">Age</span>
                    <output aria-labelledby="age-label" aria-live="polite" className={cx(inputClass(false), "flex h-14 items-center bg-bg-subtle text-lg text-text-primary")} data-age>{age !== null && age >= 0 ? age : "—"}</output>
                    <span className="t-caption text-text-secondary">Auto</span>
                  </div>
                </div>
                <SelectField id="gender" label="Gender" placeholder="Select gender" options={GENDERS} value={v.gender ?? ""} error={errors.gender}
                  onChange={(e) => set({ gender: e.target.value })} className="[&_select]:h-14" />
              </div>
            )}

            {s.key === "address" && (
              <div className="flex flex-col gap-5">
                <SelectField id="state" label="State" placeholder="Select state" options={INDIAN_STATES} value={v.state ?? ""} error={errors.state} className="[&_select]:h-14"
                  onChange={(e) => { setV((p) => ({ ...p, state: e.target.value, district: "", communityId: "", communityName: "", communityOther: "" })); clearErr("state", "district", "communityId"); }} />
                {v.state && (districts
                  ? <SelectField id="district" label="District" placeholder="Select district" options={districts} value={v.district ?? ""} error={errors.district} className="[&_select]:h-14"
                      onChange={(e) => set({ district: e.target.value })} />
                  : <TextField id="district" label="District" value={v.district ?? ""} error={errors.district} className="[&_input]:h-14"
                      onChange={(e) => set({ district: e.target.value })} />)}
                {showLines && (
                  <fieldset className="flex flex-col gap-4" data-address-lines>
                    <legend className="sr-only">Address</legend>
                    <TextField id="addressLine1" label="Address line 1" hint="House or flat number, building" autoComplete="address-line1" maxLength={150} value={v.addressLine1 ?? ""} error={errors.addressLine1} onChange={(e) => set({ addressLine1: e.target.value })} />
                    <TextField id="addressLine2" label="Address line 2" hint="Street, area or locality" autoComplete="address-line2" maxLength={150} value={v.addressLine2 ?? ""} error={errors.addressLine2} onChange={(e) => set({ addressLine2: e.target.value })} />
                    <TextField id="addressLine3" label="Address line 3" hint="Village, town or city, and PIN code" autoComplete="address-line3" maxLength={150} value={v.addressLine3 ?? ""} error={errors.addressLine3} onChange={(e) => set({ addressLine3: e.target.value })} />
                  </fieldset>
                )}
              </div>
            )}

            {s.key === "caste" && (
              <div className="flex flex-col gap-3">
                <p className="t-body-s text-text-secondary">Showing the list for <span className="font-medium text-text-primary">{v.state || "your state"}</span>. <button type="button" onClick={() => go(1)} className="text-text-accent underline">Change state</button></p>
                <CommunityPicker label="Caste" state={v.state ?? ""} error={errors.communityId}
                  value={{ id: v.communityId ?? "", name: v.communityName ?? "", other: v.communityOther ?? "" }}
                  onChange={(c) => set({ communityId: c.id, communityName: c.name, communityOther: c.other })} />
              </div>
            )}

            {s.key === "profession" && (
              <fieldset className="flex flex-col gap-2" aria-describedby={errors.profession ? "profession-err" : undefined}>
                <legend className="sr-only">Profession</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {ROLES.map((r) => {
                    const on = v.profession === r.key;
                    return (
                      <label key={r.key} className={cx("flex min-h-16 cursor-pointer items-center gap-3 rounded-ds-lg border bg-bg-surface p-3 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-border-focus",
                        on ? "border-2 border-action-primary p-[11px]" : "border-border-default hover:border-border-strong")} data-profession={r.key}>
                        <input type="radio" name="profession" value={r.key} checked={on} onChange={() => set({ profession: r.key })} className="sr-only" />
                        <span className={cx("flex size-10 shrink-0 items-center justify-center rounded-full", on ? "bg-action-primary text-text-on-inverse" : "bg-bg-subtle text-text-secondary")}><Icon name={r.icon} size={20} /></span>
                        <span className="flex min-w-0 flex-col"><span className="t-label-m text-text-primary">{r.title}</span><span className="t-caption text-text-secondary">{r.description}</span></span>
                      </label>
                    );
                  })}
                </div>
                {errors.profession && <p id="profession-err" className="t-caption flex items-center gap-1 text-status-error"><Icon name="alert-circle" size={16} />{errors.profession}</p>}
              </fieldset>
            )}

            {s.key === "contact" && (
              <div className="flex flex-col gap-5">
                <FieldShell id="mobile" label="Mobile number" error={errors.mobile} hint="The 6-digit code is sent here.">
                  <div className={cx(inputClass(!!errors.mobile), "flex h-14 items-center gap-2 text-lg focus-within:border-2 focus-within:border-border-focus focus-within:px-[15px]")}>
                    <span className="text-text-secondary">+91</span>
                    <input id="mobile" name="mobile" inputMode="numeric" autoComplete="tel-national" maxLength={10} value={v.mobile ?? ""} aria-invalid={!!errors.mobile || undefined}
                      onChange={(e) => set({ mobile: e.target.value.replace(/\D/g, "").slice(0, 10) })} className="min-w-0 flex-1 bg-transparent outline-none" />
                  </div>
                </FieldShell>
                <TextField id="email" label="Email" required={false} type="email" autoComplete="email" autoCapitalize="none" hint="For receipts and updates. You can add it later."
                  value={v.email ?? ""} error={errors.email} onChange={(e) => set({ email: e.target.value })} className="[&_input]:h-14 [&_input]:text-lg" />
                <div className="flex flex-col gap-1 rounded-ds-lg bg-bg-subtle p-3">
                  <Checkbox name="consentTerms" checked={v.consentTerms === "on"} onChange={(c) => set({ consentTerms: c ? "on" : "" })}
                    label={<>I agree to the BECCI <a href="/terms" target="_blank" className="text-text-accent underline">Terms</a> and <a href="/privacy" target="_blank" className="text-text-accent underline">Privacy notice</a></>} />
                  {errors.consentTerms && <p className="t-caption flex items-center gap-1 pl-8 text-status-error"><Icon name="alert-circle" size={16} />{errors.consentTerms}</p>}
                  <Checkbox name="consentComms" checked={v.consentComms === "on"} onChange={(c) => set({ consentComms: c ? "on" : "" })} label="Send me BECCI programme updates (optional)" />
                </div>
              </div>
            )}

            <div className="flex items-center gap-3">
              {step > 0 && <button type="button" onClick={() => go(step - 1)} className={pillOutline}><Icon name="arrow-left" size={16} />Back</button>}
              <button type="submit" disabled={pending} className={cx(pillPrimary, "flex-1")}>
                {step < LAST ? "Continue" : pending ? "Sending…" : "Send code"}<Icon name="arrow-right" size={16} />
              </button>
            </div>
            {step === 0 && <p className="text-center text-[14px] text-text-secondary">Already registered? <Link href="/sign-in" className="font-medium text-action-primary hover:underline">Sign in</Link></p>}
          </form>
    </JoinShell>
  );
}
