"use client";
// Step 1 of the member journey — basic registration on one form: personal details, address, caste, profession,
// mobile and email, then "Send code" (step 2: the 6-digit code).
// Age comes from the date of birth. State drives the District list and the Caste list; District reveals three address
// lines; "Others" asks for the caste as declared. Email is optional; everything else is required.
// The draft is kept on this device only until the code is confirmed; it never holds a code or token.
import Link from "next/link";
import { useEffect, useState, useTransition, type FormEvent } from "react";
import { Alert, FieldShell, Icon, SelectField, TextField, inputClass, cx } from "@/design/ui";
import { JoinShell, pillPrimary } from "@/components/JoinShell";
import { Checkbox } from "@/design/interactive";
import { CommunityPicker } from "@/components/CommunityPicker";
import { WheelDatePicker } from "@/components/WheelDatePicker";
import { ROLES } from "@/lib/bdp";
import { DISTRICTS, INDIAN_STATES, ageOf } from "@/lib/regform";
import { submitRegistration, validateRegistration, type FieldErrors, type RegValues } from "../actions";

const DRAFT = "bdp-registration-draft-v3";
const GENDERS = ["Male", "Female", "Transgender", "Prefer not to disclose"];
const SECTIONS = [
  { key: "personal", title: "About you", lead: "Your name as you’d like it on your membership, and your date of birth." },
  { key: "address", title: "Your address", lead: "Choose your state and district, then enter your address. It stays private." },
  { key: "caste", title: "Your caste", lead: "The list follows the state in your address. Recorded as declared; never shown publicly." },
  { key: "profession", title: "What do you do?", lead: "Your profile questions depend on this. You can add more roles later." },
  { key: "contact", title: "Mobile and email", lead: "We’ll send a 6-digit code to your mobile to confirm it. Email is optional." },
] as const;
// Field order on the page, so the first error gets focus.
const ORDER = ["fullName", "dob", "gender", "state", "district", "addressLine1", "addressLine2", "addressLine3", "communityId", "profession", "mobile", "email", "consentTerms"];
const FOCUS: Record<string, string> = { communityId: "community", profession: "profession-first" };

function Section({ n, k, children }: { n: number; k: (typeof SECTIONS)[number]["key"]; children: React.ReactNode }) {
  const sx = SECTIONS[n];
  return (
    <section aria-labelledby={`sec-${k}`} className="grid grid-cols-1 gap-5 border-t border-border-default pt-7 first:border-0 first:pt-0 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-12 lg:pt-10" data-reg-section={k}>
      <div className="flex flex-col gap-1 lg:self-start">
        <h2 id={`sec-${k}`} className="text-[22px] font-medium leading-tight tracking-[-0.01em] text-action-primary md:text-[24px]"><span className="mr-2 text-text-tertiary">{n + 1}.</span>{sx.title}</h2>
        <p className="text-[15px] text-text-secondary">{sx.lead}</p>
      </div>
      {children}
    </section>
  );
}

export default function RegistrationWizard() {
  const [v, setV] = useState<RegValues>({ consentTerms: "on" });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState("");
  const [pending, start] = useTransition();
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      localStorage.removeItem("bdp-registration-draft-v2");
      const d = JSON.parse(localStorage.getItem(DRAFT) || "null") as { v?: RegValues } | null;
      if (d?.v) setV({ consentTerms: "on", ...d.v });
    } catch {}
    setLoaded(true);
  }, []);
  // Saved only after the draft has been read, so the empty first render never overwrites it.
  useEffect(() => { if (loaded) try { localStorage.setItem(DRAFT, JSON.stringify({ v })); } catch {} }, [v, loaded]);

  const clearErr = (...ks: string[]) => setErrors((e) => { const n = { ...e }; ks.forEach((k) => delete n[k]); return n; });
  const set = (patch: RegValues) => { setV((p) => ({ ...p, ...patch })); clearErr(...Object.keys(patch)); };
  const showErrors = (errs: FieldErrors) => {
    setErrors(errs);
    const first = ORDER.find((k) => errs[k]);
    if (first) requestAnimationFrame(() => {
      const el = first === "consentTerms" ? document.querySelector<HTMLElement>("input[name=consentTerms]") : document.getElementById(FOCUS[first] ?? first);
      el?.scrollIntoView({ block: "center", behavior: "smooth" });
      el?.focus({ preventScroll: true });
    });
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    const errs = await validateRegistration(v, "all");
    if (v.consentTerms !== "on") errs.consentTerms = "Agree to the Terms and Privacy notice to continue.";
    if (Object.keys(errs).length) return showErrors(errs);
    setFormError("");
    // The draft is cleared before the code is sent (a successful send navigates away) and restored on any error.
    try { localStorage.removeItem(DRAFT); } catch {}
    start(async () => {
      const r = await submitRegistration(v);
      if (r) try { localStorage.setItem(DRAFT, JSON.stringify({ v })); } catch {}
      if (r?.errors) showErrors(r.errors);
      else if (r?.error) setFormError(r.error);
    });
  }

  const age = v.dob ? ageOf(v.dob) : null;
  const districts = DISTRICTS[v.state ?? ""];
  const showLines = !!(v.district ?? "").trim();
  return (
    <JoinShell wide tag="Registration" title="Register with" accent="BECCI." headerLink={{ href: "/sign-in", label: "Sign in" }}
      lead="One form, then a 6-digit code to your mobile. Registering is free and is separate from BECCI membership, which you can apply for later.">
          <form onSubmit={submit} noValidate className="flex flex-col gap-7 lg:gap-10" data-reg-form>
            {formError && <Alert tone="error" title="We couldn’t send the code">{formError}</Alert>}
            {Object.keys(errors).length > 1 && <p role="alert" className="t-body-s rounded-ds-md bg-status-error-bg px-3 py-2 text-status-error" data-reg-errors>{Object.keys(errors).length} fields need your attention.</p>}

            <Section n={0} k="personal">
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <TextField id="fullName" label="Full name" autoComplete="name" autoCapitalize="words" value={v.fullName ?? ""} error={errors.fullName}
                  onChange={(e) => set({ fullName: e.target.value })} className="md:col-span-2 [&_input]:h-14 [&_input]:text-lg" />
                <div className="grid grid-cols-[minmax(0,1fr)_96px] gap-3">
                  <WheelDatePicker id="dob" label="Date of birth" value={v.dob ?? ""} error={errors.dob} onChange={(dob) => set({ dob })} />
                  <div className="flex flex-col gap-2">
                    <span id="age-label" className="t-label-m text-text-primary">Age</span>
                    <output aria-labelledby="age-label" aria-live="polite" className={cx(inputClass(false), "flex h-14 items-center bg-bg-subtle text-lg text-text-primary")} data-age>{age !== null && age >= 0 ? age : "—"}</output>
                    <span className="t-caption text-text-secondary">Auto</span>
                  </div>
                </div>
                <SelectField id="gender" label="Gender" placeholder="Select gender" options={GENDERS} value={v.gender ?? ""} error={errors.gender}
                  onChange={(e) => set({ gender: e.target.value })} className="[&_select]:h-14" />
              </div>
            </Section>

            <Section n={1} k="address">
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <SelectField id="state" label="State" placeholder="Select state" options={INDIAN_STATES} value={v.state ?? ""} error={errors.state} className="[&_select]:h-14"
                  onChange={(e) => { setV((p) => ({ ...p, state: e.target.value, district: "", communityId: "", communityName: "", communityOther: "" })); clearErr("state", "district", "communityId"); }} />
                {v.state && (districts
                  ? <SelectField id="district" label="District" placeholder="Select district" options={districts} value={v.district ?? ""} error={errors.district} className="[&_select]:h-14"
                      onChange={(e) => set({ district: e.target.value })} />
                  : <TextField id="district" label="District" value={v.district ?? ""} error={errors.district} className="[&_input]:h-14"
                      onChange={(e) => set({ district: e.target.value })} />)}
                {showLines && (
                  <fieldset className="grid grid-cols-1 gap-4 md:col-span-2 md:grid-cols-3" data-address-lines>
                    <legend className="sr-only">Address</legend>
                    <TextField id="addressLine1" label="Address line 1" hint="House or flat number, building" autoComplete="address-line1" maxLength={150} value={v.addressLine1 ?? ""} error={errors.addressLine1} onChange={(e) => set({ addressLine1: e.target.value })} />
                    <TextField id="addressLine2" label="Address line 2" hint="Street, area or locality" autoComplete="address-line2" maxLength={150} value={v.addressLine2 ?? ""} error={errors.addressLine2} onChange={(e) => set({ addressLine2: e.target.value })} />
                    <TextField id="addressLine3" label="Address line 3" hint="Village, town or city, and PIN code" autoComplete="address-line3" maxLength={150} value={v.addressLine3 ?? ""} error={errors.addressLine3} onChange={(e) => set({ addressLine3: e.target.value })} />
                  </fieldset>
                )}
              </div>
            </Section>

            <Section n={2} k="caste">
              <div className="flex flex-col gap-3 md:max-w-[calc(50%-10px)]">
                <CommunityPicker label="Caste" state={v.state ?? ""} error={errors.communityId}
                  value={{ id: v.communityId ?? "", name: v.communityName ?? "", other: v.communityOther ?? "" }}
                  onChange={(c) => set({ communityId: c.id, communityName: c.name, communityOther: c.other })} />
              </div>
            </Section>

            <Section n={3} k="profession">
              <fieldset className="flex flex-col gap-2" aria-describedby={errors.profession ? "profession-err" : undefined}>
                <legend className="sr-only">Profession</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {ROLES.map((r, i) => {
                    const on = v.profession === r.key;
                    return (
                      <label key={r.key} className={cx("flex min-h-16 cursor-pointer items-center gap-3 rounded-ds-lg border bg-bg-surface p-3 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-border-focus",
                        on ? "border-2 border-action-primary p-[11px]" : "border-border-default hover:border-border-strong")} data-profession={r.key}>
                        <input type="radio" id={i === 0 ? "profession-first" : undefined} name="profession" value={r.key} checked={on} onChange={() => set({ profession: r.key })} className="sr-only" />
                        <span className={cx("flex size-10 shrink-0 items-center justify-center rounded-full", on ? "bg-action-primary text-text-on-inverse" : "bg-bg-subtle text-text-secondary")}><Icon name={r.icon} size={20} /></span>
                        <span className="flex min-w-0 flex-col"><span className="t-label-m text-text-primary">{r.title}</span><span className="t-caption text-text-secondary">{r.description}</span></span>
                      </label>
                    );
                  })}
                </div>
                {errors.profession && <p id="profession-err" className="t-caption flex items-center gap-1 text-status-error"><Icon name="alert-circle" size={16} />{errors.profession}</p>}
              </fieldset>
            </Section>

            <Section n={4} k="contact">
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <FieldShell id="mobile" label="Mobile number" error={errors.mobile} hint="The 6-digit code is sent here.">
                  <div className={cx(inputClass(!!errors.mobile), "flex h-14 items-center gap-2 text-lg focus-within:border-2 focus-within:border-border-focus focus-within:px-[15px]")}>
                    <span className="text-text-secondary">+91</span>
                    <input id="mobile" name="mobile" inputMode="numeric" autoComplete="tel-national" maxLength={10} value={v.mobile ?? ""} aria-invalid={!!errors.mobile || undefined}
                      onChange={(e) => set({ mobile: e.target.value.replace(/\D/g, "").slice(0, 10) })} className="min-w-0 flex-1 bg-transparent outline-none" />
                  </div>
                </FieldShell>
                <TextField id="email" label="Email" required={false} type="email" autoComplete="email" autoCapitalize="none" hint="For receipts and updates. You can add it later."
                  value={v.email ?? ""} error={errors.email} onChange={(e) => set({ email: e.target.value })} className="[&_input]:h-14 [&_input]:text-lg" />
                <div className="flex flex-col gap-1 rounded-ds-lg bg-bg-subtle p-3 md:col-span-2">
                  <Checkbox name="consentTerms" checked={v.consentTerms === "on"} onChange={(c) => set({ consentTerms: c ? "on" : "" })}
                    label={<>I agree to the BECCI <a href="/terms" target="_blank" className="text-text-accent underline">Terms</a> and <a href="/privacy" target="_blank" className="text-text-accent underline">Privacy notice</a></>} />
                  {errors.consentTerms && <p className="t-caption flex items-center gap-1 pl-8 text-status-error"><Icon name="alert-circle" size={16} />{errors.consentTerms}</p>}
                  <Checkbox name="consentComms" checked={v.consentComms === "on"} onChange={(c) => set({ consentComms: c ? "on" : "" })} label="Send me BECCI programme updates (optional)" />
                </div>
              </div>
            </Section>

            <div className="flex flex-col-reverse gap-4 border-t border-border-default pt-7 lg:flex-row lg:items-center lg:justify-between lg:pl-[308px]">
              <p className="text-center text-[14px] text-text-secondary lg:text-left">Already registered? <Link href="/sign-in" className="font-medium text-action-primary hover:underline">Sign in</Link></p>
              <button type="submit" disabled={pending} className={cx(pillPrimary, "w-full lg:w-auto lg:min-w-[240px]")}>
                {pending ? "Sending…" : "Send code"}<Icon name="arrow-right" size={16} />
              </button>
            </div>
          </form>
    </JoinShell>
  );
}
