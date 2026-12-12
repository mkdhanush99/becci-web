"use client";
import Link from "next/link";
import { useActionState } from "react";
import { Alert, Button, FieldShell, TextField, btnClass, cx, inputClass } from "@/design/ui";
import { deleteMember, type DeleteState } from "./actions";

export function DeleteForm({ memberId, mobileHint }: { memberId: string; mobileHint: string }) {
  const [st, act, pending] = useActionState<DeleteState, FormData>(deleteMember, null);
  return (
    <form action={act} className="flex max-w-xl flex-col gap-5">
      <input type="hidden" name="id" value={memberId} />
      {st?.error && <Alert tone="error" title="Not deleted">{st.error}</Alert>}
      <TextField id="confirm" name="confirm" label="Type the member's mobile number to confirm" hint={`10 digits, ending ${mobileHint}`} inputMode="numeric" autoComplete="off" maxLength={14}
        defaultValue={st?.confirm} error={st?.errors?.confirm} />
      <FieldShell id="reason" label="Reason" hint="Kept in the audit log." error={st?.errors?.reason}>
        <textarea id="reason" name="reason" rows={3} maxLength={400} defaultValue={st?.reason} aria-invalid={!!st?.errors?.reason || undefined} className={cx(inputClass(!!st?.errors?.reason), "min-h-24")} />
      </FieldShell>
      <div className="flex gap-3">
        <Link href={`/admin/members/${memberId}`} className={btnClass("secondary")}>Cancel</Link>
        <Button type="submit" variant="danger" iconLeft="trash" loading={pending}>Delete account permanently</Button>
      </div>
    </form>
  );
}
