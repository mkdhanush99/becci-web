"use client";
// Officer decision on a community verification request. Only the moves allowed from the current status are offered;
// the server checks them again.
import { useActionState, useState } from "react";
import { Button, inputClass } from "@/design/ui";
import { decideCommunity, type CvState } from "./actions";

const HELP: Record<string, [string, string]> = {
  under_review: ["Start review", "You are checking the certificate. The member sees “Under review”."],
  info_required: ["Ask for more information", "The certificate is unclear, cropped, for a different person or community, or missing."],
  verified: ["Verify", "The certificate is legible, in the member's name, and names the declared community."],
  rejected: ["Reject", "The certificate cannot be accepted. The declaration stays self-declared."],
};

export function CommunityDecision({ id, moves, needNote }: { id: string; moves: string[]; needNote: string[] }) {
  const [st, act, pending] = useActionState(decideCommunity.bind(null, id), null as CvState);
  const [d, setD] = useState("");
  return (
    <form action={act} className="flex flex-col gap-4 rounded-ds-lg border border-border-default bg-bg-surface p-5" data-cv-decision>
      <h2 className="t-h3 text-text-primary">Decision</h2>
      <input type="hidden" name="decision" value={d} />
      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">Decision</legend>
        {moves.map((k) => (
          <label key={k} className="flex cursor-pointer items-start gap-3 rounded-ds-md border border-border-default p-3 has-[:checked]:border-action-primary has-[:checked]:bg-bg-accent-soft">
            <input type="radio" name="choice" value={k} checked={d === k} onChange={() => setD(k)} className="mt-1 size-4" data-move={k} />
            <span><span className="t-label-m block text-text-primary">{HELP[k][0]}</span><span className="t-caption text-text-secondary">{HELP[k][1]}</span></span>
          </label>
        ))}
      </fieldset>
      {d === "verified" && <label className="t-body-s flex items-start gap-2 text-text-primary"><input type="checkbox" name="compared" className="mt-1 size-4" />I compared the certificate with the declared community and the member&apos;s name.</label>}
      {d && (
        <div className="flex flex-col gap-1.5">
          <label htmlFor="cv-note" className="t-label-m text-text-primary">{needNote.includes(d) ? "Reason for the member" : "Note (optional, kept in the history)"}</label>
          <textarea id="cv-note" name="note" rows={3} maxLength={1000} defaultValue={st?.note} className={inputClass(!!st?.error)} />
        </div>
      )}
      {st?.error && <p role="alert" className="t-body-s text-status-error">{st.error}</p>}
      <Button type="submit" disabled={pending || !d} className="w-fit">{pending ? "Saving…" : "Save decision"}</Button>
    </form>
  );
}
