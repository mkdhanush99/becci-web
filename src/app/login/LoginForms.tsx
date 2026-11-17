"use client";
import { useActionState, useState } from "react";
import { requestLogin, resendOtp, verifyOtp } from "./actions";

export function MobileForm() {
  const [err, action, pending] = useActionState(requestLogin, null);
  return (
    <form action={action} className="space-y-4">
      <div><label className="lbl" htmlFor="mobile">Registered mobile number</label>
        <input id="mobile" name="mobile" type="tel" inputMode="numeric" maxLength={10} pattern="[6-9][0-9]{9}" required autoComplete="tel-national" className="field" /></div>
      {err && <p role="alert" className="text-sm text-red-800">{err}</p>}
      <button className="btn w-full" disabled={pending}>Send OTP</button>
    </form>
  );
}

export function OtpForm({ masked }: { masked: string }) {
  const [err, action, pending] = useActionState(verifyOtp, null);
  const [msg, setMsg] = useState("");
  return (
    <form action={action} className="space-y-4">
      <p className="text-sm text-slate">If this number is registered, we&apos;ve sent a 6-digit code to <b>{masked}</b>. It is valid for 5 minutes.</p>
      <div><label className="lbl" htmlFor="code">OTP</label>
        <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required autoFocus className="field text-center text-2xl tracking-[0.5em]" /></div>
      {err && <p role="alert" className="text-sm text-red-800">{err}</p>}
      {msg && <p className="text-sm text-teal">{msg}</p>}
      <button className="btn w-full" disabled={pending}>Verify</button>
      <button type="button" className="w-full py-2 text-sm font-semibold text-bluetext" onClick={async () => setMsg(await resendOtp())}>Resend OTP</button>
    </form>
  );
}
