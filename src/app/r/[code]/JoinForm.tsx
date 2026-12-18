"use client";
import { useActionState } from "react";
import Link from "next/link";
import { Alert, Button, FieldShell, inputClass } from "@/design/ui";
import { joinFree, type JoinState } from "./actions";

export function JoinForm({ code, states }: { code: string; states: string[] }) {
  const [st, act, pending] = useActionState<JoinState, FormData>(joinFree, null);
  const e = st?.errors ?? {};
  return (
    <form action={act} className="flex flex-col gap-4" data-join-free noValidate>
      <input type="hidden" name="code" value={code} />
      {st?.error && <Alert tone="error" title="Could not continue">{st.error}</Alert>}
      <FieldShell id="jf-name" label="Full name" error={e.name}><input id="jf-name" name="name" autoComplete="name" maxLength={150} className={inputClass(!!e.name)} /></FieldShell>
      <FieldShell id="jf-mobile" label="Mobile number" hint="We send a code to confirm it. This is how you sign in." error={e.mobile}>
        <input id="jf-mobile" name="mobile" type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={10} className={inputClass(!!e.mobile)} />
      </FieldShell>
      <FieldShell id="jf-biz" label="Business name" required={false}><input id="jf-biz" name="business" maxLength={150} className={inputClass(false)} /></FieldShell>
      <div className="grid gap-4 sm:grid-cols-2">
        <FieldShell id="jf-city" label="City" required={false}><input id="jf-city" name="city" autoComplete="address-level2" maxLength={80} className={inputClass(false)} /></FieldShell>
        <FieldShell id="jf-state" label="State" required={false}>
          <select id="jf-state" name="state" defaultValue="" className={inputClass(false)}><option value="">Choose</option>{states.map((s) => <option key={s}>{s}</option>)}</select>
        </FieldShell>
      </div>
      <label className="t-body-s flex items-start gap-3 text-text-secondary">
        <input type="checkbox" name="consent" className="mt-1 size-4" aria-invalid={!!e.consent} />
        <span>I agree to the <Link href="/terms" className="text-text-accent underline">Terms</Link> and <Link href="/privacy" className="text-text-accent underline">Privacy notice</Link>.</span>
      </label>
      {e.consent && <p role="alert" className="t-body-s -mt-2 text-status-error">{e.consent}</p>}
      <label className="t-body-s flex items-start gap-3 text-text-secondary"><input type="checkbox" name="comms" defaultChecked className="mt-1 size-4" /><span>Send me BECCI updates by SMS and email.</span></label>
      <Button type="submit" disabled={pending} className="w-full sm:w-fit">{pending ? "Sending code…" : "Join free"}</Button>
    </form>
  );
}
