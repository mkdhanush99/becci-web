"use client";
import { useState, useTransition } from "react";
import type { Vis } from "@/design/ui";
import { Radio, VisibilityMenu } from "@/design/interactive";
import { BizFrame, panel } from "../../businesses/BizFrame";
import { saveScope } from "../actions";

type V = { scope: string; offerVis: Vis; seekVis: Vis; availabilityVis: Vis };
const ALLOWED: Vis[] = ["public", "members", "private"];

export function ScopeForm({ options, initial }: { options: { value: string; label: string }[]; initial: V }) {
  const [v, setV] = useState(initial);
  const [pending, start] = useTransition();
  const row = (k: "offerVis" | "seekVis" | "availabilityVis", label: string) => (
    <div className="flex items-center gap-3 rounded-ds-md border border-border-default px-4 py-3">
      <span className="t-body-m flex-1 text-text-primary">{label}</span>
      <VisibilityMenu value={v[k]} allowed={ALLOWED} onChange={(m) => setV({ ...v, [k]: m })} />
    </div>
  );
  return (
    <BizFrame crumb="Networking" title="Where and who" lead="Geographic scope and who can see your networking preferences." mobileTitle="Networking" formId="scope-form" pending={pending} cancelHref="/networking">
      <form id="scope-form" onSubmit={(e) => { e.preventDefault(); start(() => saveScope(v)); }} className={panel}>
        <fieldset className="flex flex-col">
          <legend className="t-label-m mb-3 text-text-primary">Scope</legend>
          {options.map((o) => <Radio key={o.value} name="scope" value={o.value} label={o.label} checked={v.scope === o.value} onChange={(x) => setV({ ...v, scope: x })} />)}
        </fieldset>
        <div className="flex flex-col gap-3">
          {row("offerVis", "I offer")}{row("seekVis", "I seek")}{row("availabilityVis", "Availability")}
        </div>
      </form>
    </BizFrame>
  );
}
