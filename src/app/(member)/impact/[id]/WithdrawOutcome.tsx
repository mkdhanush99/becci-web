"use client";
import { useActionState } from "react";
import { Alert } from "@/design/ui";
import { ConfirmSubmit } from "@/design/ConfirmSubmit";
import { withdrawOutcome, type OState } from "../actions";

export function WithdrawOutcome({ id }: { id: string }) {
  const [st, act] = useActionState(withdrawOutcome, null as OState);
  return (
    <form action={act} className="flex flex-col gap-2" data-withdraw-outcome>
      <input type="hidden" name="id" value={id} />
      {st?.error && <Alert tone="error" title="Not done">{st.error}</Alert>}
      <ConfirmSubmit label="Withdraw" variant="ghost" title="Withdraw this outcome?" body="It will no longer count, and the linked transaction can be recorded again." confirmLabel="Withdraw outcome" />
    </form>
  );
}
