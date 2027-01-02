"use client";
import { useActionState, useEffect, useRef, useState, type ComponentProps } from "react";
import { Button, FieldShell, Icon, TextField, inputClass } from "@/design/ui";
import { checkAdminOtp, checkTotp, resendAdminOtp, sendAdminOtp, setOwnPassword, staffSignIn, type St } from "./actions";

/** After a failed submit, move focus to the field the error belongs to (the error itself is role=alert). */
function useFocusError(st: St, fallback: string) {
  useEffect(() => {
    if (!st?.error) return;
    const el = document.getElementById(st.field ?? fallback) as HTMLInputElement | null;
    el?.focus(); el?.select?.();
  }, [st, fallback]);
}

/** Password input with a show/hide toggle (44px target). */
function PasswordField({ id, label, hint, error, ...p }: Omit<ComponentProps<"input">, "id" | "type"> & { id: string; label: string; hint?: React.ReactNode; error?: string | null }) {
  const [show, setShow] = useState(false);
  return (
    <FieldShell id={id} label={label} hint={hint} error={error}>
      <div className="relative">
        <input id={id} name={id} required type={show ? "text" : "password"} autoCapitalize="none" spellCheck={false}
          aria-invalid={!!error || undefined} aria-describedby={error ? `${id}-err` : hint ? `${id}-hint` : undefined}
          className={`${inputClass(!!error)} pr-14`} {...p} />
        <button type="button" onClick={() => setShow((s) => !s)} aria-pressed={show} aria-label={show ? "Hide password" : "Show password"}
          className="absolute inset-y-0 right-1 my-auto flex size-11 items-center justify-center rounded-ds-md text-text-secondary hover:text-text-primary">
          <Icon name={show ? "eye-off" : "eye"} size={20} />
        </button>
      </div>
    </FieldShell>
  );
}

export function MobileStep() {
  const [st, act, pending] = useActionState(sendAdminOtp, null);
  const [mobile, setMobile] = useState("");
  useFocusError(st, "mobile");
  return (
    <form action={act} className="flex flex-col gap-4">
      <TextField id="mobile" name="mobile" label="Registered mobile number" type="tel" inputMode="tel" maxLength={16} autoComplete="tel-national" autoFocus
        value={mobile} onChange={(e) => setMobile(e.target.value)} hint="10 digits. +91 is fine." error={st?.error} />
      <Button loading={pending} icon="arrow-right">Send code</Button>
    </form>
  );
}

export function OtpStep({ masked }: { masked: string }) {
  const [st, act, pending] = useActionState(checkAdminOtp, null);
  const [rs, resend, resending] = useActionState(resendAdminOtp, null);
  useFocusError(st, "code");
  return (
    <div className="flex flex-col gap-4">
      <form action={act} className="flex flex-col gap-4">
        <TextField id="code" name="code" label="6-digit code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus
          hint={masked ? `Sent by SMS to ${masked}, if that number has admin access.` : "Sent by SMS, if that number has admin access."} error={st?.error} className="[&_input]:text-center [&_input]:tracking-[0.3em]" />
        <Button loading={pending} icon="arrow-right">Continue</Button>
      </form>
      <form action={resend} className="flex flex-wrap items-center gap-x-4">
        <button disabled={resending} className="t-label-s inline-flex min-h-11 items-center text-text-accent underline underline-offset-2 disabled:opacity-60" data-resend>Send the code again</button>
        <a href="/admin/sign-in" className="t-label-s inline-flex min-h-11 items-center text-text-accent underline underline-offset-2">Use a different number</a>
        {(rs?.error || rs?.done) && <p role="status" className="t-caption w-full text-text-secondary">{rs.error ?? rs.done}</p>}
      </form>
    </div>
  );
}

export function TotpStep({ hint }: { hint?: string }) {
  const [st, act, pending] = useActionState(checkTotp, null);
  useFocusError(st, "totp");
  return (
    <form action={act} className="flex flex-col gap-4">
      <TextField id="totp" name="code" label="6-digit code from your authenticator app" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus
        hint={hint} error={st?.error} className="[&_input]:text-center [&_input]:tracking-[0.3em]" />
      <Button loading={pending} icon="arrow-right">Verify and sign in</Button>
    </form>
  );
}

export function StaffIdStep() {
  const [st, act, pending] = useActionState(staffSignIn, null);
  useFocusError(st, "password");
  return (
    <form action={act} className="flex flex-col gap-4" data-staff-signin>
      <TextField id="loginId" name="loginId" label="Staff ID" autoComplete="username" defaultValue={st?.loginId} key={st?.loginId} autoCapitalize="none" spellCheck={false} autoFocus={!st}
        hint="The ID the Super admin gave you, for example ravi.k" />
      <PasswordField id="password" label="Password" autoComplete="current-password" error={st?.error}
        hint="First time? Use the temporary password you were given." />
      <Button loading={pending} icon="arrow-right">Continue</Button>
      <p className="t-caption text-text-secondary">Forgot your password? Ask the Super admin to give you a new temporary one.</p>
    </form>
  );
}

const RULES = (pw: string, again: string, loginId: string) => [
  { ok: pw.length >= 10, text: "At least 10 characters" },
  { ok: /[a-z]/i.test(pw) && /\d/.test(pw), text: "Letters and at least one number" },
  { ok: !!pw && !(loginId && pw.toLowerCase().includes(loginId.toLowerCase())), text: "Does not contain your staff ID" },
  { ok: !!pw && pw === again, text: "Both entries match" },
];

export function NewPasswordStep({ loginId }: { loginId: string }) {
  const [st, act, pending] = useActionState(setOwnPassword, null);
  const [pw, setPw] = useState(""), [again, setAgain] = useState("");
  const form = useRef<HTMLFormElement>(null);
  useFocusError(st, "np");
  const rules = RULES(pw, again, loginId);
  return (
    <form ref={form} action={act} className="flex flex-col gap-4" data-new-password>
      <PasswordField id="np" name="password" label="New password" autoComplete="new-password" autoFocus value={pw} onChange={(e) => setPw(e.target.value)}
        error={st?.field !== "np2" ? st?.error : undefined} />
      <ul className="flex flex-col gap-1" aria-label="Password rules">
        {rules.map((r) => (
          <li key={r.text} className={`t-caption flex items-center gap-2 ${r.ok ? "text-status-success" : "text-text-secondary"}`}>
            <Icon name={r.ok ? "check-circle" : "alert-circle"} size={16} />{r.text}<span className="sr-only">{r.ok ? " (done)" : " (not yet)"}</span>
          </li>
        ))}
        <li className="t-caption flex items-center gap-2 text-text-secondary"><Icon name="alert-circle" size={16} />Different from the temporary password</li>
      </ul>
      <PasswordField id="np2" name="again" label="New password again" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)}
        error={st?.field === "np2" ? st?.error : undefined} />
      <Button loading={pending} icon="arrow-right">Save and continue</Button>
    </form>
  );
}

/** Authenticator enrolment. On a phone the QR cannot be scanned by the same phone, so the app link and Copy key lead. */
export function EnrolPanel({ qr, url, secret }: { qr: string; url: string; secret: string }) {
  const [copied, setCopied] = useState(false);
  const groups = secret.match(/.{1,4}/g) ?? [];
  const copy = async () => { try { await navigator.clipboard.writeText(secret); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { /* manual key stays visible */ } };
  const qrBlock = (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={qr} alt="QR code for your authenticator app. The same key is written out next to it." width={144} height={144} className="shrink-0 rounded-ds-sm border border-border-default bg-white" />
  );
  return (
    <div className="flex flex-col gap-4 rounded-ds-md border border-border-default bg-bg-surface p-4" data-enrol>
      <a href={url} className="t-label-m inline-flex min-h-12 items-center justify-center gap-2 rounded-ds-md bg-bg-inverse px-4 text-text-on-inverse sm:hidden" data-open-app>
        <Icon name="smartphone" size={18} />Open in authenticator app
      </a>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="hidden sm:block">{qrBlock}</div>
        <div className="flex min-w-0 flex-col gap-2">
          <p className="t-caption text-text-secondary">Or type this key into the app</p>
          <p className="t-label-m flex flex-wrap gap-x-2 gap-y-1 font-mono text-text-primary" data-testid="totp-secret">
            {groups.map((g, i) => <span key={i} className="whitespace-nowrap">{g}</span>)}
          </p>
          <button type="button" onClick={copy} className="t-label-s inline-flex min-h-11 items-center gap-2 self-start text-text-accent" data-copy-key>
            <Icon name={copied ? "check" : "copy"} size={16} />{copied ? "Key copied" : "Copy key"}
          </button>
        </div>
      </div>
      <details className="sm:hidden">
        <summary className="t-label-s inline-flex min-h-11 cursor-pointer items-center text-text-accent">Setting up on another device? Show the QR code</summary>
        <div className="pt-2">{qrBlock}</div>
      </details>
    </div>
  );
}
