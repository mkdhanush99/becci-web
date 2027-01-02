"use client";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Alert, Button, ButtonLink, FieldShell, TextField, inputClass, cx } from "@/design/ui";
import { Checkbox, OtpInput, Radio, Toggle } from "@/design/interactive";
import { checkFreshCode, confirmMobileChange, requestDataAction, sendFreshCode, startMobileChange, updateEmail } from "./actions";

function Submit({ children, variant = "primary" }: { children: string; variant?: "primary" | "danger" }) {
  const { pending } = useFormStatus();
  return <Button type="submit" variant={variant} disabled={pending}>{pending ? "Please wait…" : children}</Button>;
}
const Actions = ({ children }: { children: React.ReactNode }) => <div className="flex gap-3 pt-2"><ButtonLink href="/settings" variant="secondary">Cancel</ButtonLink>{children}</div>;

/** Before a mobile or email change: a code to the number on the account now. */
export function FreshCode({ what, masked, sent, testMode }: { what: "mobile" | "email"; masked: string; sent: boolean; testMode: boolean }) {
  const [a, send] = useActionState(sendFreshCode, null);
  const [c, check] = useActionState(checkFreshCode, null);
  const box = "flex flex-col gap-5 rounded-ds-lg border border-border-default bg-bg-surface p-4 sm:p-6";
  if (!sent) return (
    <form action={send} className={box} data-fresh="send">
      <input type="hidden" name="for" value={what} />
      <p className="t-body-m text-text-primary">First we check it is you. We will send a code to {masked}, the number you sign in with.</p>
      {a?.error && <Alert tone="error" title="Code not sent">{a.error}</Alert>}
      <p className="t-caption text-text-secondary">No longer have this number? Use <a href="/account-recovery" className="text-text-accent hover:underline">account recovery</a>.</p>
      <Actions><Submit>Send code</Submit></Actions>
    </form>
  );
  return (
    <form action={check} className={box} data-fresh="check">
      <input type="hidden" name="for" value={what} />
      <p className="t-body-m text-text-primary">Enter the 6-digit code sent to {masked}.</p>
      <OtpInput error={!!c?.error} />
      {c?.error && <Alert tone="error" title="Code not accepted">{c.error}</Alert>}
      {testMode && <p className="t-caption rounded-ds-sm bg-status-warning-bg px-2 py-1 text-status-warning">Development mode: test code 1234 is accepted.</p>}
      <Actions><Submit>Confirm it is me</Submit></Actions>
    </form>
  );
}

export function MobileForm() {
  const [s, action] = useActionState(startMobileChange, null);
  return (
    <form action={action} className="flex flex-col gap-6 rounded-ds-lg border border-border-default bg-bg-surface p-4 sm:p-6">
      <FieldShell id="mobile" label="New mobile number" hint="We will send a code to the new number." error={s?.error}>
        <div className={cx(inputClass(!!s?.error), "flex items-center gap-2 focus-within:border-2 focus-within:border-border-focus focus-within:px-[15px]")}>
          <span>+91</span><input id="mobile" name="mobile" inputMode="numeric" maxLength={10} required autoComplete="tel-national" className="flex-1 bg-transparent outline-none" />
        </div>
      </FieldShell>
      <Actions><Submit>Send code</Submit></Actions>
    </form>
  );
}

export function MobileCodeForm({ testMode }: { testMode: boolean }) {
  const [s, action] = useActionState(confirmMobileChange, null);
  return (
    <form action={action} className="flex flex-col gap-5 rounded-ds-lg border border-border-default bg-bg-surface p-4 sm:p-6">
      <OtpInput error={!!s?.error} />
      {s?.error && <Alert tone="error" title="Code not accepted">{s.error}</Alert>}
      <p className="t-caption text-text-secondary">After this, you sign in with the new number. Your profile and Passport stay the same.</p>
      {testMode && <p className="t-caption rounded-ds-sm bg-status-warning-bg px-2 py-1 text-status-warning">Development mode: test code 1234 is accepted.</p>}
      <Actions><Submit>Confirm new number</Submit></Actions>
    </form>
  );
}

export function EmailForm({ email }: { email: string }) {
  const [s, action] = useActionState(updateEmail, null);
  return (
    <form action={action} className="flex flex-col gap-6 rounded-ds-lg border border-border-default bg-bg-surface p-4 sm:p-6">
      <TextField id="email" type="email" label="Email" defaultValue={email} error={s?.error} autoComplete="email" hint="Used for registration and membership updates. Private by default." />
      <Actions><Submit>Save</Submit></Actions>
    </form>
  );
}

export function CommunicationForm({ on, action }: { on: boolean; action: (fd: FormData) => void }) {
  return (
    <form action={action} className="flex flex-col gap-4 rounded-ds-lg border border-border-default bg-bg-surface p-4 sm:p-6">
      <Toggle name="programmeUpdates" label="BECCI programme updates by SMS and email" defaultChecked={on} />
      <p className="t-caption text-text-secondary">Registration, membership and security messages are always sent — they are part of your account.</p>
      <Actions><Submit>Save</Submit></Actions>
    </form>
  );
}

export function DeleteForm() {
  const [s, action] = useActionState(requestDataAction, null);
  return (
    <form action={action} className="flex flex-col gap-5 rounded-ds-lg border border-border-default bg-bg-surface p-4 sm:p-6">
      {s?.error && <Alert tone="error" title="Not sent">{s.error}</Alert>}
      <fieldset className="flex flex-col">
        <legend className="t-label-m mb-2">What would you like?</legend>
        <Radio name="kind" value="DEACTIVATE" label="Deactivate" sub="Hide your Passport and pause your account. You can come back later." defaultChecked />
        <Radio name="kind" value="DELETE" label="Delete" sub="Remove your profile and documents, except records BECCI must keep by law." />
      </fieldset>
      <FieldShell id="reason" label="Reason" required={false}><textarea id="reason" name="reason" rows={3} maxLength={500} className={inputClass(false)} /></FieldShell>
      <Checkbox name="confirm" label="I understand BECCI reviews this request within 30 days and may contact me first. PDFs I already shared cannot be recalled." />
      <Actions><Submit variant="danger">Send request</Submit></Actions>
    </form>
  );
}
