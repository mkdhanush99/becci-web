"use client";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { FieldShell, Icon, Alert, inputClass, cx } from "@/design/ui";
import { pillPrimary } from "@/components/JoinShell";
import { quickSignIn, type QuickState } from "./actions";

function Submit() {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending} className={cx(pillPrimary, "w-full")}>{pending ? "Signing in…" : "Sign in"}{!pending && <Icon name="arrow-right" size={16} />}</button>;
}

export default function QuickForm() {
  const [st, action] = useActionState<QuickState, FormData>(quickSignIn, null);
  return (
    <form action={action} className="mt-7 flex flex-col gap-5">
      {st?.error && <Alert tone="error" title="Could not sign in">{st.error}</Alert>}
      <FieldShell id="username" label="Username">
        <div className={cx(inputClass(false), "flex h-14 items-center text-lg focus-within:border-2 focus-within:border-border-focus focus-within:px-[15px]")}>
          <input id="username" name="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" required className="min-w-0 flex-1 bg-transparent outline-none" autoFocus />
        </div>
      </FieldShell>
      <FieldShell id="password" label="Password">
        <div className={cx(inputClass(false), "flex h-14 items-center text-lg focus-within:border-2 focus-within:border-border-focus focus-within:px-[15px]")}>
          <input id="password" name="password" type="password" autoComplete="current-password" required className="min-w-0 flex-1 bg-transparent outline-none" />
        </div>
      </FieldShell>
      <Submit />
    </form>
  );
}
