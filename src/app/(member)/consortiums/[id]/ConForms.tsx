"use client";
// Action forms on the consortium page. Each posts to a server action that re-checks everything.
import { useActionState, useState } from "react";
import { Alert, Button, FieldShell, TextField, inputClass } from "@/design/ui";
import { ConfirmSubmit, ValueButton } from "@/design/ConfirmSubmit";
import { answerInvite, decideRequest, invite, leadMove, leave, removePart, reportConsortium, requestJoin, setRole, uploadDocs, type CState } from "../actions";

const Err = ({ st }: { st: CState }) => (st?.error ? <Alert tone="error" title="Not done">{st.error}</Alert> : null);

export function LeadMoves({ id, moves }: { id: string; moves: { to: string; label: string; danger?: boolean; body: string }[] }) {
  const [st, act] = useActionState(leadMove, null as CState);
  if (!moves.length) return null;
  return (
    <form action={act} className="flex flex-col gap-3" data-lead-moves>
      <input type="hidden" name="id" value={id} />
      <Err st={st} />
      <div className="flex flex-col gap-2">
        {moves.map((m) => <ConfirmSubmit key={m.to} label={m.label} variant={m.danger ? "danger" : "secondary"} title={`${m.label}?`} body={m.body} confirmLabel={m.label} name="to" value={m.to} />)}
      </div>
    </form>
  );
}

export function InviteForm({ id, memberId, name }: { id: string; memberId: string; name: string }) {
  const [st, act, pending] = useActionState(invite, null as CState);
  return (
    <form action={act} className="flex flex-col gap-3" data-invite-form={memberId}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="memberId" value={memberId} />
      <Err st={st} />
      <TextField id={`role-${memberId}`} name="role" label="Proposed role" required={false} maxLength={120} hint="For example: Cold-chain partner" />
      <FieldShell id={`msg-${memberId}`} label={`Message to ${name}`}>
        <textarea id={`msg-${memberId}`} name="message" maxLength={500} className={inputClass(false) + " min-h-20"} />
      </FieldShell>
      <div><Button disabled={pending} iconLeft="plus">{pending ? "Inviting…" : "Send invitation"}</Button></div>
    </form>
  );
}

export function AnswerInvite({ id, businesses, notice }: { id: string; businesses: { id: string; name: string }[]; notice: string }) {
  const [st, act] = useActionState(answerInvite, null as CState);
  return (
    <form action={act} className="flex flex-col gap-3" data-answer-invite>
      <input type="hidden" name="id" value={id} />
      <Err st={st} />
      {businesses.length > 0 && (
        <FieldShell id="businessId" label="Business you join with">
          <select id="businessId" name="businessId" className={inputClass(false)} defaultValue={businesses[0].id}>
            {businesses.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            <option value="">Join as myself</option>
          </select>
        </FieldShell>
      )}
      <p className="t-body-s text-text-secondary">{notice}</p>
      <label className="t-body-s flex items-start gap-3"><input type="checkbox" name="ack" className="mt-0.5 size-5" />I understand. Joining creates no commitment.</label>
      <div className="flex flex-wrap gap-2">
        <ValueButton name="decision" value="accept">Accept invitation</ValueButton>
        <ValueButton name="decision" value="decline" variant="ghost">Decline</ValueButton>
      </div>
    </form>
  );
}

export function JoinForm({ id, notice }: { id: string; notice: string }) {
  const [st, act, pending] = useActionState(requestJoin, null as CState);
  const f = st?.fields ?? {};
  return (
    <form action={act} className="flex flex-col gap-3" key={JSON.stringify(st?.values ?? {})} data-join-form>
      <input type="hidden" name="id" value={id} />
      <Err st={st} />
      <FieldShell id="contribution" label="What you can contribute" error={f.contribution} hint="Capability, capacity or coverage. No phone numbers or email addresses.">
        <textarea id="contribution" name="contribution" defaultValue={st?.values?.contribution} maxLength={500} className={inputClass(!!f.contribution) + " min-h-24"} />
      </FieldShell>
      <TextField id="join-message" name="message" label="Note to the lead" required={false} defaultValue={st?.values?.message} maxLength={500} />
      <p className="t-body-s text-text-secondary">{notice}</p>
      <label className="t-body-s flex items-start gap-3"><input type="checkbox" name="ack" className="mt-0.5 size-5" />I understand. Joining creates no commitment.</label>
      <div><Button disabled={pending}>{pending ? "Sending…" : "Ask to join"}</Button></div>
    </form>
  );
}

export function DecideRequest({ partId }: { partId: string }) {
  const [st, act] = useActionState(decideRequest, null as CState);
  return (
    <form action={act} className="flex flex-col gap-2" data-decide-request={partId}>
      <input type="hidden" name="partId" value={partId} />
      <Err st={st} />
      <div className="flex flex-wrap gap-2">
        <ValueButton name="decision" value="accept" variant="secondary" className="!min-h-10">Accept</ValueButton>
        <ValueButton name="decision" value="decline" variant="ghost" className="!min-h-10">Decline</ValueButton>
      </div>
    </form>
  );
}

export function RoleForm({ partId, role, responsibility, canRemove }: { partId: string; role: string; responsibility: string; canRemove: boolean }) {
  const [st, act] = useActionState(setRole, null as CState);
  const [st2, act2] = useActionState(removePart, null as CState);
  const [open, setOpen] = useState(false);
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="t-label-m min-h-11 w-fit text-text-accent hover:underline" data-edit-role={partId}>Edit role</button>;
  return (
    <div className="flex flex-col gap-3">
      <form action={act} className="flex flex-col gap-3" data-role-form={partId}>
        <input type="hidden" name="partId" value={partId} />
        <Err st={st} />
        <TextField id={`r-${partId}`} name="role" label="Role" required={false} defaultValue={role} maxLength={120} />
        <TextField id={`resp-${partId}`} name="responsibility" label="Responsibility" required={false} defaultValue={responsibility} maxLength={500} />
        <div className="flex gap-2"><Button variant="secondary" className="!min-h-10">Save role</Button><Button type="button" variant="ghost" className="!min-h-10" onClick={() => setOpen(false)}>Cancel</Button></div>
      </form>
      {canRemove && (
        <form action={act2} data-remove-form={partId}>
          <input type="hidden" name="partId" value={partId} />
          <Err st={st2} />
          <ConfirmSubmit label="Remove from consortium" variant="danger" title="Remove this participant?" body="They are told and cannot be invited again." confirmLabel="Remove" />
        </form>
      )}
    </div>
  );
}

export function LeaveForm({ id }: { id: string }) {
  const [st, act] = useActionState(leave, null as CState);
  return (
    <form action={act} className="flex flex-col gap-2" data-leave>
      <input type="hidden" name="id" value={id} />
      <Err st={st} />
      <ConfirmSubmit label="Leave consortium" variant="ghost" title="Leave this consortium?" body="The lead is told. You keep no obligation." confirmLabel="Leave" />
    </form>
  );
}

export function DocsForm({ id }: { id: string }) {
  const [st, act, pending] = useActionState(uploadDocs, null as CState);
  return (
    <form action={act} className="flex flex-col gap-3" data-docs-form>
      <input type="hidden" name="id" value={id} />
      <Err st={st} />
      <FieldShell id="docs" label="Share a document with participants" hint="PDF, JPG or PNG, up to 5 MB each. At most 10 per consortium.">
        <input id="docs" name="docs" type="file" multiple accept=".pdf,.jpg,.jpeg,.png" className="t-body-s" />
      </FieldShell>
      <label className="t-body-s flex items-start gap-3"><input type="checkbox" name="docConsent" className="mt-0.5 size-5" />I consent to sharing these documents with the accepted participants of this consortium.</label>
      <div><Button variant="secondary" disabled={pending}>{pending ? "Uploading…" : "Share document"}</Button></div>
    </form>
  );
}

export function ReportForm({ id }: { id: string }) {
  const [st, act] = useActionState(reportConsortium, null as CState);
  const [open, setOpen] = useState(false);
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="t-label-m min-h-11 w-fit text-text-secondary underline-offset-2 hover:text-text-primary hover:underline">Report this consortium</button>;
  return (
    <form action={act} className="flex flex-col gap-3" data-report-form key={JSON.stringify(st?.values ?? {})}>
      <input type="hidden" name="id" value={id} />
      <Err st={st} />
      <FieldShell id="reason" label="What is wrong?" hint="For example: asks for money, misleading, not a real business.">
        <textarea id="reason" name="reason" defaultValue={st?.values?.reason} maxLength={500} className={inputClass(false) + " min-h-24"} />
      </FieldShell>
      <div className="flex gap-3"><Button variant="secondary">Send report</Button><Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button></div>
    </form>
  );
}
