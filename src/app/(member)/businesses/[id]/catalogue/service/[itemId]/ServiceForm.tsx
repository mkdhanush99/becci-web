"use client";
import { useActionState, useState } from "react";
import { Alert, SelectField, TextField, type Vis } from "@/design/ui";
import { Chip, Toggle, VisibilityMenu } from "@/design/interactive";
import { DURATIONS, SERVICE_CATEGORIES, SERVICE_PRICING, type ItemData, type ItemVis, type PriceMode } from "@/lib/catalogue";
import { BizFrame, panel } from "../../../../BizFrame";
import { saveService, type ItemResult } from "../../actions";

const ALLOWED: Vis[] = ["public", "members", "private"];

export function ServiceForm({ bizId, itemId, crumb, areas, initial }: { bizId: string; itemId: string | null; crumb: string; areas: string[]; initial: ItemData & { name: string; visibility: ItemVis; featured: boolean } }) {
  const [state, action, pending] = useActionState<ItemResult, FormData>(saveService.bind(null, bizId, itemId), null);
  const sv = state?.values, i = initial;
  const [mode, setMode] = useState<PriceMode>((sv?.priceMode as PriceMode) ?? i.price?.mode ?? "fixed");
  const e = state?.errors ?? {};
  const n = Object.keys(e).length;
  const val = (k: string, d: string | number | undefined) => sv?.[k] ?? (d == null ? "" : String(d));
  const areaOpts = i.serviceArea && !areas.includes(i.serviceArea) ? [i.serviceArea, ...areas] : areas;
  return (
    <BizFrame crumb={crumb} title={itemId ? "Edit service" : "Add service"} mobileTitle={itemId ? "Edit service" : "Add service"} formId="service-form" pending={pending}
      cancelHref={`/businesses/${bizId}/catalogue?tab=services`}>
      <form id="service-form" action={action} className={panel} noValidate>
        {n > 0 && <Alert tone="error" title={n === 1 ? "1 thing needs your attention" : `${n} things need your attention`}>{Object.values(e).join(" ")}</Alert>}
        <TextField id="name" label="Service name" defaultValue={val("name", i.name)} error={e.name} maxLength={120} />
        <SelectField key={`category:${sv?.category ?? ""}`} id="category" label="Category" placeholder="Select" options={SERVICE_CATEGORIES} defaultValue={val("category", i.category)} error={e.category} />
        <TextField id="shortDesc" label="Short description" required={false} defaultValue={val("shortDesc", i.shortDesc)} maxLength={160} />
        <SelectField key={`duration:${sv?.duration ?? ""}`} id="duration" label="Duration" required={false} placeholder="Select" options={DURATIONS} defaultValue={val("duration", i.duration)} />
        <fieldset className="flex flex-col gap-3">
          <legend className="t-label-m mb-3 text-text-primary">Pricing</legend>
          <input type="hidden" name="priceMode" value={mode} />
          <div className="flex flex-wrap gap-2">{SERVICE_PRICING.map((p) => <Chip key={p.value} label={p.label} selected={mode === p.value} onToggle={() => setMode(p.value)} />)}</div>
        </fieldset>
        {(mode === "fixed" || mode === "per_person") && <TextField id="priceAmount" label={mode === "per_person" ? "Price per person (₹)" : "Price (₹)"} inputMode="decimal" defaultValue={val("priceAmount", i.price?.amount)} error={e.priceAmount} />}
        <SelectField key={`serviceArea:${sv?.serviceArea ?? ""}`} id="serviceArea" label="Service area" placeholder="Select" options={areaOpts} defaultValue={val("serviceArea", i.serviceArea)} error={e.serviceArea} />
        <div className="flex flex-col">
          <Toggle name="enquiry" label="Show “Send enquiry”" defaultChecked={sv ? sv.enquiry === "on" : i.enquiry ?? true} />
          <Toggle name="featured" label="Featured on Passport" defaultChecked={sv ? sv.featured === "on" : i.featured} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="t-body-s text-text-secondary">Visibility</span>
          <VisibilityMenu name="visibility" value={val("visibility", i.visibility) as Vis} allowed={ALLOWED} />
          {mode !== "request" && mode !== "hidden" && <><span className="t-body-s text-text-secondary">Price:</span><VisibilityMenu name="priceVis" value={val("priceVis", i.priceVis ?? "public") as Vis} allowed={ALLOWED} /></>}
        </div>
      </form>
    </BizFrame>
  );
}
