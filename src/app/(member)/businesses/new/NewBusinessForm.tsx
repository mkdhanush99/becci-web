"use client";
import { useActionState } from "react";
import { Alert, Icon, TextField } from "@/design/ui";
import { Radio } from "@/design/interactive";
import { KINDS } from "@/lib/business";
import { BizFrame, panel } from "../BizFrame";
import { createBusiness, type FormState } from "../actions";

export function NewBusinessForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(createBusiness, null);
  const e = state?.errors ?? {};
  return (
    <BizFrame crumb="Businesses / New" title="Add your business" lead="Start with the name. Everything else can come later." mobileTitle="New business"
      formId="biz-new" pending={pending} mobileLabel="Create and continue">
      <form id="biz-new" action={action} className={panel} noValidate>
        {Object.keys(e).length > 1 && <Alert tone="error" title={`${Object.keys(e).length} things need your attention`}>{Object.values(e).join(" ")}</Alert>}
        <TextField id="name" label="Business / enterprise name" hint="As registered, or as customers know it." error={e.name} maxLength={120} autoComplete="organization" defaultValue={state?.values?.name ?? ""} />
        <fieldset className="flex flex-col gap-1">
          <legend className="t-label-m mb-3 text-text-primary">What kind of business is it?</legend>
          {KINDS.map((k) => <Radio key={k.value} name="kind" value={k.value} label={k.label} defaultChecked={(state?.values?.kind ?? KINDS[0].value) === k.value} />)}
          {e.kind && <p className="t-caption flex items-center gap-1 text-status-error"><Icon name="alert-circle" size={16} />{e.kind}</p>}
        </fieldset>
      </form>
    </BizFrame>
  );
}
