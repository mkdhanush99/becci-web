"use client";
import { useActionState } from "react";
import { Icon } from "@/design/ui";
import { Radio } from "@/design/interactive";
import { CONSTITUTIONS } from "@/lib/business";
import { BizFrame, panel } from "../../BizFrame";
import { saveConstitution, type FormState } from "../../actions";

export function ConstitutionForm({ id, setup, crumb, value }: { id: string; setup: boolean; crumb: string; value: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveConstitution.bind(null, id, setup), null);
  const err = state?.errors?.constitution;
  return (
    <BizFrame crumb={crumb} title="How is the business set up?" lead="This decides which registrations we ask about next." mobileTitle="Constitution"
      formId="biz-constitution" pending={pending} setup={setup} sections={{ id, current: "constitution" }}>
      <form id="biz-constitution" action={action} className={panel} noValidate>
        <fieldset className="flex flex-col">
          <legend className="sr-only">Constitution</legend>
          {CONSTITUTIONS.map((c) => <Radio key={c} name="constitution" value={c} label={c} defaultChecked={value === c} />)}
          {err && <p className="t-caption mt-2 flex items-center gap-1 text-status-error"><Icon name="alert-circle" size={16} />{err}</p>}
        </fieldset>
      </form>
    </BizFrame>
  );
}
