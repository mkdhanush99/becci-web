"use client";
import Link from "next/link";
import { startTransition, useActionState, useState } from "react";
import { Alert, Button, FieldShell, SelectField, TextField, btnClass, cx, inputClass } from "@/design/ui";
import { Checkbox, ChipGroup } from "@/design/interactive";
import { CommunityPicker, type CommunityValue } from "@/components/CommunityPicker";
import { INDIAN_STATES } from "@/lib/regform";
import type { EditField, EditSection } from "@/lib/member-edit";
import type { PField } from "@/lib/profiles";
import { saveMemberEdits, type EditState } from "./actions";

export type ProfileBlock = { role: string; title: string; fields: PField[]; values: Record<string, unknown> };
export type BusinessBlock = { id: string; name: string; values: Record<string, string> };

const Section = ({ title, lead, children }: { title: string; lead?: string; children: React.ReactNode }) => (
  <section className="rounded-ds-md border border-border-default bg-bg-surface p-6">
    <h2 className="t-h3 text-text-primary">{title}</h2>
    {lead && <p className="t-body-s mt-1 text-text-secondary">{lead}</p>}
    <div className="mt-5 grid gap-5 md:grid-cols-2">{children}</div>
  </section>
);

function Field({ f, name, value, error }: { f: EditField; name: string; value: string; error?: string }) {
  const span = f.half ? "" : "md:col-span-2";
  if (f.kind === "select") return <SelectField id={name} label={f.label} required={!!f.required} hint={f.hint} error={error} className={span} defaultValue={value} placeholder={f.required ? undefined : "Not set"}
    options={(f.options ?? []).map((o) => ({ value: o, label: f.optionLabels?.[o] ?? o }))} />;
  if (f.kind === "textarea") return (
    <FieldShell id={name} label={f.label} required={!!f.required} hint={f.hint ?? (f.max ? `Up to ${f.max} characters.` : undefined)} error={error} className={span}>
      <textarea id={name} name={name} defaultValue={value} maxLength={f.max} rows={f.max && f.max > 300 ? 5 : 3} aria-invalid={!!error || undefined} className={cx(inputClass(!!error), "min-h-24")} />
    </FieldShell>
  );
  return <TextField id={name} label={f.label} required={!!f.required} hint={f.hint} error={error} className={span} defaultValue={value} maxLength={f.max}
    type={f.kind === "tel" ? "tel" : f.kind} inputMode={f.kind === "tel" ? "numeric" : undefined} />;
}

/** `sent` = what the admin last submitted (kept after a failed save, so typed answers are not lost); undefined on first load. */
function ProfileField({ role, f, value, sent, error }: { role: string; f: PField; value: unknown; sent?: string; error?: string }) {
  const name = `p:${role}:${f.k}`;
  const resubmitted = sent !== undefined;
  const str = resubmitted ? sent : typeof value === "string" ? value : "";
  switch (f.type) {
    case "select": case "radio":
      return <SelectField id={name} label={f.label} required={false} error={error} defaultValue={str} placeholder="Not set" options={f.options} />;
    case "textarea":
      return <FieldShell id={name} label={f.label} required={false} hint={`Up to ${f.max} characters.`} error={error} className="md:col-span-2">
        <textarea id={name} name={name} defaultValue={str} maxLength={f.max} rows={3} className={cx(inputClass(!!error), "min-h-24")} />
      </FieldShell>;
    case "list": {
      const items = resubmitted ? sent.split("\n") : Array.isArray(value) ? (value as string[]) : [];
      return <FieldShell id={name} label={f.label} required={false} hint={`One per line, up to ${f.max}.`} error={error} className="md:col-span-2">
        <textarea id={name} name={name} defaultValue={items.join("\n")} rows={Math.min(8, Math.max(3, items.length + 1))} className={cx(inputClass(!!error), "min-h-24")} />
      </FieldShell>;
    }
    case "chips": {
      const sel = resubmitted ? sent.split("\n").filter(Boolean) : Array.isArray(value) ? (value as string[]) : [];
      const options = [...f.options, ...sel.filter((x) => !f.options.includes(x))];
      return <div className="flex flex-col gap-2 md:col-span-2"><span className="t-label-m text-text-primary">{f.label}</span><ChipGroup name={name} options={options} defaultValue={sel} /></div>;
    }
    case "toggle":
      return <div className="md:col-span-2"><Checkbox name={name} label={f.label} defaultChecked={resubmitted ? sent === "on" : value === true} /></div>;
    case "visibility": return null;
    default:
      return <TextField id={name} label={f.label} required={false} error={error} defaultValue={str} maxLength={200} />;
  }
}

export function EditForm({ memberId, sections, initial, profiles, businesses, businessFields }: {
  memberId: string; sections: EditSection[]; initial: Record<string, string>; profiles: ProfileBlock[]; businesses: BusinessBlock[]; businessFields: EditField[];
}) {
  const [st, act, pending] = useActionState<EditState, FormData>(saveMemberEdits, null);
  const val = (k: string, fallback = "") => st?.values?.[k] ?? fallback;
  const err = (k: string) => st?.errors?.[k];
  const [commState, setCommState] = useState(initial.commState);
  const [community, setCommunity] = useState<CommunityValue>({ id: initial.communityId, name: initial.communityName, other: initial.communityOther });
  const errorCount = Object.keys(st?.errors ?? {}).length;
  return (
    // Submitted by hand (not via the form action) so a failed save does not reset the form: every typed value,
    // including the community picker, stays exactly as the admin left it.
    <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => act(fd)); }} className="flex max-w-[1040px] flex-col gap-6" noValidate>
      <input type="hidden" name="memberId" value={memberId} />
      {(st?.error || errorCount > 0) && <Alert tone="error" title={st?.error ?? `Check ${errorCount === 1 ? "1 field" : `${errorCount} fields`} below.`} />}

      {sections.map((s) => (
        <Section key={s.key} title={s.title} lead={s.lead}>
          {s.fields.map((f) => <Field key={f.k} f={f} name={f.k} value={val(f.k, initial[f.k])} error={err(f.k)} />)}
          {s.key === "membership" && (
            <>
              <SelectField id="commState" label="State (community list)" required={false} value={commState} placeholder="Not set" options={INDIAN_STATES}
                onChange={(e) => { setCommState(e.target.value); setCommunity({ id: "", name: "", other: "" }); }} />
              <CommunityPicker state={commState} value={community} onChange={setCommunity} error={err("communityId")} />
              <input type="hidden" name="c_id" value={community.id} />
              <input type="hidden" name="c_name" value={community.name} />
              <input type="hidden" name="c_other" value={community.other} />
            </>
          )}
        </Section>
      ))}

      {profiles.map((p) => (
        <Section key={p.role} title={p.title} lead="The member's own answers from their profile. Visibility choices stay with the member.">
          <input type="hidden" name={`$p:${p.role}`} value="1" />
          {p.fields.map((f) => <ProfileField key={f.k} role={p.role} f={f} value={p.values[f.k]} sent={st?.values ? (st.values[`p:${p.role}:${f.k}`] ?? "") : undefined} error={err(`p:${p.role}:${f.k}`)} />)}
        </Section>
      ))}

      {businesses.map((b) => (
        <Section key={b.id} title={`Business · ${b.name}`} lead="Basic details. Registrations, catalogue, photos and documents stay with the member's business tools.">
          <input type="hidden" name={`$b:${b.id}`} value="1" />
          {businessFields.map((f) => <Field key={f.k} f={f} name={`b:${b.id}:${f.k}`} value={val(`b:${b.id}:${f.k}`, b.values[f.k])} error={err(`b:${b.id}:${f.k}`)} />)}
        </Section>
      ))}

      <section className="rounded-ds-md border-2 border-border-focus bg-bg-surface p-6">
        <h2 className="t-h3 text-text-primary">Reason for the change</h2>
        <p className="t-body-s mt-1 text-text-secondary">Required. Recorded in the audit log with your name and the list of fields changed (not their values). The member is told which details changed.</p>
        <FieldShell id="reason" label="Reason" error={err("reason")} className="mt-4">
          <textarea id="reason" name="reason" rows={2} maxLength={300} defaultValue="" placeholder="e.g. Member asked to correct the spelling of their name (support ticket)" aria-invalid={!!err("reason") || undefined} className={cx(inputClass(!!err("reason")), "min-h-20")} />
        </FieldShell>
        <div className="mt-5 flex justify-end gap-3">
          <Link href={`/admin/members/${memberId}`} className={btnClass("secondary")}>Cancel</Link>
          <Button disabled={pending}>{pending ? "Saving…" : "Save changes"}</Button>
        </div>
      </section>
    </form>
  );
}
