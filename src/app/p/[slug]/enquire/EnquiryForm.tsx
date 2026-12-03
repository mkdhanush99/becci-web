"use client";
// Figma Q1 form with the Q1err states: an error summary, errors under each field, and the rate limit.
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Alert, Button, Icon, TrustNote, cx, inputClass } from "@/design/ui";
import type { EnqState } from "./actions";

const TYPES: [string, string][] = [["product", "Product enquiry"], ["service", "Service enquiry"], ["partnership", "Partnership"], ["general", "General"]];

function Submit() {
  const { pending } = useFormStatus();
  return <Button icon={pending ? undefined : "arrow-right"} disabled={pending}>{pending ? "Sending…" : "Send enquiry"}</Button>;
}

function Field({ id, label, required, hint, error, children }: { id: string; label: string; required: boolean; hint?: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2"><label htmlFor={id} className="t-label-m flex-1 text-text-primary">{label}</label><span className="t-caption text-text-secondary">{required ? "Required" : "Optional"}</span></div>
      {children}
      {error ? <p id={`${id}-err`} className="t-caption flex items-center gap-1 text-status-error"><Icon name="alert-circle" size={16} />{error}</p> : hint ? <p className="t-caption text-text-secondary">{hint}</p> : null}
    </div>
  );
}

export function EnquiryForm({ action, to, about, items, defaults }: { action: (s: EnqState, fd: FormData) => Promise<EnqState>; to: string; about: string; items: string[]; defaults: { name: string; email: string } }) {
  const [st, act] = useActionState(action, null);
  const v = st?.values ?? {};
  const e = st?.errors ?? {};
  const count = Object.keys(e).length;
  const err = (k: keyof typeof e) => (e[k] ? { "aria-invalid": true, "aria-describedby": `${k}-err` } : {});
  return (
    <form action={act} className="flex flex-col gap-6" noValidate>
      <div key={JSON.stringify(v)} className="contents">
      <p className="t-body-s rounded-ds-md bg-bg-subtle px-3 py-2 text-text-secondary">To: {to}</p>
      {count > 0 && (
        <div role="alert" className="rounded-ds-md border border-status-error bg-status-error-bg px-4 py-3">
          <p className="t-body-m-strong text-text-primary">{count === 1 ? "1 thing needs" : `${count} things need`} your attention</p>
          <ul className="t-body-s mt-1 text-status-error">{Object.values(e).map((m) => <li key={m}>· {m}</li>)}</ul>
        </div>
      )}
      {st?.limit && <Alert tone="error" title="Too many enquiries">{st.limit}</Alert>}
      {st?.failed && <Alert tone="warning" title="Couldn't send">{st.failed}</Alert>}
      <Field id="name" label="Your name" required error={e.name}><input id="name" name="name" autoComplete="name" defaultValue={v.name ?? defaults.name} className={inputClass(!!e.name)} {...err("name")} /></Field>
      <Field id="business" label="Business name" required={false}><input id="business" name="business" autoComplete="organization" defaultValue={v.business} className={inputClass(false)} /></Field>
      <Field id="email" label="Email" required hint="Replies come to this address." error={e.email}><input id="email" name="email" type="email" autoComplete="email" inputMode="email" defaultValue={v.email ?? defaults.email} className={inputClass(!!e.email)} {...err("email")} /></Field>
      <Field id="type" label="Enquiry type" required error={e.type}>
        <div className="relative"><select id="type" name="type" defaultValue={v.type ?? (about ? "product" : "")} className={cx(inputClass(!!e.type), "appearance-none pr-11")} {...err("type")}><option value="" disabled>Choose</option>{TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><Icon name="chevron-down" size={20} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2" /></div>
      </Field>
      {items.length > 0 && (
        <Field id="about" label="About" required={false}>
          <div className="relative"><select id="about" name="about" defaultValue={v.about ?? about} className={cx(inputClass(false), "appearance-none pr-11")}><option value="">Not about a particular product</option>{items.map((x) => <option key={x} value={x}>{x}</option>)}</select><Icon name="chevron-down" size={20} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2" /></div>
        </Field>
      )}
      <Field id="subject" label="Subject" required error={e.subject}><input id="subject" name="subject" maxLength={120} defaultValue={v.subject ?? (about ? `Enquiry about ${about}` : "")} className={inputClass(!!e.subject)} {...err("subject")} /></Field>
      <Field id="message" label="Message" required hint="Up to 1,000 characters." error={e.message}>
        <textarea id="message" name="message" rows={5} maxLength={1000} defaultValue={v.message} className={cx(inputClass(!!e.message), "min-h-32")} {...err("message")} />
      </Field>
      {/* Honeypot for bots; hidden from people and assistive technology. */}
      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      <div className="flex flex-col gap-2">
        <label className="t-body-m flex min-h-11 cursor-pointer items-start gap-3 text-text-primary">
          <input type="checkbox" name="consent" defaultChecked={v.consent === "on"} className="mt-1 size-5 shrink-0 accent-[var(--color-action-primary)]" {...err("consent")} />
          I agree BECCI may pass this message and my email to the member.
        </label>
        {e.consent && <p id="consent-err" className="t-caption flex items-center gap-1 text-status-error"><Icon name="alert-circle" size={16} />{e.consent}</p>}
      </div>
      <TrustNote>The member&apos;s phone and email are not shown to you. Limited to 5 enquiries an hour to prevent spam.</TrustNote>
      <div><Submit /></div>
      </div>
    </form>
  );
}
