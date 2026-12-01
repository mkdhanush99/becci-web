"use client";
import { useActionState, useState } from "react";
import { Alert, Icon, cx, inputClass } from "@/design/ui";
import { BizFrame, panel } from "../../BizFrame";
import { saveDescription, type FormState } from "../../actions";

function Area({ id, label, max, rows, value, set, note, error }: { id: string; label: string; max: number; rows: number; value: string; set: (s: string) => void; note?: string; error?: string }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex"><label htmlFor={id} className="t-label-m flex-1 text-text-primary">{label}</label><span className="t-caption text-text-secondary">Required</span></div>
      <textarea id={id} name={id} rows={rows} maxLength={max} value={value} onChange={(e) => set(e.target.value)} aria-invalid={!!error || undefined}
        aria-describedby={`${id}-count`} className={cx(inputClass(!!error), "resize-y")} />
      {error && <p className="t-caption flex items-center gap-1 text-status-error"><Icon name="alert-circle" size={16} />{error}</p>}
      <p id={`${id}-count`} className="t-caption text-text-secondary">{value.length} / {max}{note ? ` · ${note}` : ""}</p>
    </div>
  );
}

export function DescriptionForm({ id, setup, crumb, short, full }: { id: string; setup: boolean; crumb: string; short: string; full: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveDescription.bind(null, id, setup), null);
  const [s, setS] = useState(short), [f, setF] = useState(full);
  const e = state?.errors ?? {};
  return (
    <BizFrame crumb={crumb} title="Describe your business" mobileTitle="Description" formId="biz-description" pending={pending} setup={setup}
      mobileLabel={setup ? "Save and finish" : undefined} sections={{ id, current: "description" }}>
      <form id="biz-description" action={action} className={panel} noValidate>
        {Object.keys(e).length > 1 && <Alert tone="error" title="2 things need your attention">{Object.values(e).join(" ")}</Alert>}
        <Area id="shortDesc" label="Short description" max={160} rows={2} value={s} set={setS} note="Shown on your Passport cover" error={e.shortDesc} />
        <Area id="fullDesc" label="Full description" max={1500} rows={6} value={f} set={setF} error={e.fullDesc} />
      </form>
    </BizFrame>
  );
}
