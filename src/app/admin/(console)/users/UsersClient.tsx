"use client";
import { useActionState, useEffect, useState } from "react";
import { Alert, Button, SelectField, TextField } from "@/design/ui";
import { Dialog } from "@/design/interactive";
import { inviteAdmin, updateAdmin } from "./actions";

const ROLE_OPTS = (roles: Record<string, string>) => Object.entries(roles).map(([value, label]) => ({ value, label }));

/** A temporary password, shown once. The Super admin hands it over in person; it is never shown again. */
function OneTime({ loginId, secret }: { loginId: string; secret: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col gap-2 rounded-ds-md border border-border-default bg-bg-subtle p-3" data-one-time>
      <p className="t-caption text-text-secondary">Staff ID</p><p className="t-label-m font-mono text-text-primary" data-staff-id>{loginId}</p>
      <p className="t-caption text-text-secondary">Temporary password (shown only now)</p>
      <div className="flex items-center gap-2"><p className="t-label-m break-all font-mono text-text-primary" data-temp-password>{secret}</p>
        <button type="button" className="t-label-s h-8 shrink-0 rounded-ds-md border border-border-strong px-2" onClick={async () => { try { await navigator.clipboard.writeText(secret); setCopied(true); } catch { /* blocked */ } }}>{copied ? "Copied" : "Copy"}</button></div>
      <p className="t-caption text-text-secondary">Give it to them in person or by phone call. Do not send it by email or chat.</p>
    </div>
  );
}

export function InviteAdmin({ roles }: { roles: Record<string, string> }) {
  const [open, setOpen] = useState(false);
  const [st, act, pending] = useActionState(inviteAdmin, null);
  const [how, setHow] = useState<"mobile" | "id">("mobile");
  return (
    <>
      <Button onClick={() => setOpen(true)}>Invite admin</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Invite admin">
        {st?.done ? <div className="flex flex-col gap-4"><Alert tone="success" title="Admin added">{st.done}</Alert>{st.secret && st.loginId && <OneTime loginId={st.loginId} secret={st.secret} />}<div className="flex justify-end"><Button onClick={() => setOpen(false)}>Done</Button></div></div> : (
          <form action={act} className="flex flex-col gap-4" data-invite-admin>
            <p>Access is by role and purpose. Every admin sets up an authenticator app on first sign-in.</p>
            <TextField id="inv-name" name="name" label="Name" defaultValue={st?.values?.name} key={`n${st?.values?.name}`} />
            <SelectField id="inv-role" name="role" label="Role" options={ROLE_OPTS(roles)} placeholder="Choose a role" defaultValue={st?.values?.role ?? ""} key={`r${st?.values?.role}`} />
            <fieldset className="flex flex-col gap-2"><legend className="t-label-m mb-1">Signs in with</legend>
              <label className="t-body-s flex items-center gap-2"><input type="radio" name="how" value="mobile" checked={how === "mobile"} onChange={() => setHow("mobile")} />Their mobile number and an SMS code</label>
              <label className="t-body-s flex items-center gap-2"><input type="radio" name="how" value="id" checked={how === "id"} onChange={() => setHow("id")} />A staff ID and password (no mobile number; not for Super admins)</label>
            </fieldset>
            {how === "mobile"
              ? <TextField id="inv-mobile" name="mobile" label="Mobile number (not used by a member account)" inputMode="numeric" maxLength={10} defaultValue={st?.values?.mobile} key={`m${st?.values?.mobile}`} />
              : <TextField id="inv-login" name="loginId" label="Staff ID" hint="For example ravi.k or support2. A temporary password is created for you to hand over." defaultValue={st?.values?.loginId} key={`l${st?.values?.loginId}`} autoComplete="off" />}
            {st?.error && <p role="alert" className="t-body-s text-status-error">{st.error}</p>}
            <div className="flex justify-end gap-3"><Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button disabled={pending}>Add admin</Button></div>
          </form>
        )}
      </Dialog>
    </>
  );
}

/** Super admin: give a staff ID or issue a new temporary password (not for Super admins). */
export function StaffLogin({ id, loginId }: { id: string; loginId: string }) {
  const [st, act, pending] = useActionState(updateAdmin, null);
  return (
    <form action={act} className="mt-2 flex flex-col gap-1" data-staff-login={id}>
      <input type="hidden" name="id" value={id} /><input type="hidden" name="op" value="set_login" />
      <div className="flex flex-wrap gap-2">
        <input name="loginId" defaultValue={loginId} placeholder="Staff ID" aria-label="Staff ID" className="t-body-s h-9 w-40 rounded-ds-md border border-border-strong bg-bg-surface px-2" />
        <button disabled={pending} className="t-label-s h-9 rounded-ds-md border border-border-strong px-3">{loginId ? "New temporary password" : "Give staff ID and password"}</button>
      </div>
      {st?.error && <p role="alert" className="t-caption text-status-error">{st.error}</p>}
      {st?.secret && st.loginId && <OneTime loginId={st.loginId} secret={st.secret} />}
    </form>
  );
}

export function ScopeForm({ id, role, current }: { id: string; role: string; current: string }) {
  const [st, act, pending] = useActionState(updateAdmin, null);
  return (
    <form action={act} className="mt-2 flex flex-col gap-1" data-scope-form={id}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="op" value="scope" />
      <label htmlFor={`scope-${id}`} className="t-caption text-text-secondary">{role === "state_admin" ? "States (comma separated)" : "Districts as State/District (comma separated)"}</label>
      <div className="flex flex-wrap gap-2">
        <input id={`scope-${id}`} name="scope" defaultValue={st?.values?.scope ?? current} placeholder={role === "state_admin" ? "Telangana" : "Telangana/Hyderabad"} className="t-body-s h-9 min-w-56 flex-1 rounded-ds-md border border-border-strong bg-bg-surface px-2" />
        <button disabled={pending} className="t-label-s h-9 rounded-ds-md border border-border-strong px-3">Save jurisdiction</button>
      </div>
      {(st?.error || st?.done) && <p role={st?.error ? "alert" : "status"} className={st?.error ? "t-caption text-status-error" : "t-caption text-status-success"}>{st?.error ?? st?.done}</p>}
    </form>
  );
}

export function AdminRowActions({ id, role, active, roles }: { id: string; role: string; active: boolean; roles: Record<string, string> }) {
  const [st, act, pending] = useActionState(updateAdmin, null);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => setMsg(st?.error ?? st?.done ?? null), [st]);
  return (
    <div className="flex flex-col items-end gap-1">
      <form action={act} className="flex flex-wrap items-center justify-end gap-2">
        <input type="hidden" name="id" value={id} />
        <select name="role" defaultValue={role} aria-label="Role" className="t-body-s h-9 rounded-ds-md border border-border-strong bg-bg-surface px-2">{ROLE_OPTS(roles).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
        <button name="op" value="role" disabled={pending} className="t-label-s h-9 rounded-ds-md border border-border-strong px-3">Change role</button>
        <button name="op" value="reset_mfa" disabled={pending} className="t-label-s h-9 rounded-ds-md border border-border-strong px-3">Reset MFA</button>
        <button name="op" value={active ? "deactivate" : "reactivate"} disabled={pending} className={active ? "t-label-s h-9 rounded-ds-md px-3 text-status-error" : "t-label-s h-9 rounded-ds-md px-3 text-text-accent"}>{active ? "Deactivate" : "Reactivate"}</button>
      </form>
      {msg && <p role={st?.error ? "alert" : "status"} className={st?.error ? "t-caption text-status-error" : "t-caption text-status-success"}>{msg}</p>}
    </div>
  );
}
