"use client";
import { useActionState } from "react";
import type { ReactNode } from "react";
import { Alert, Icon, SelectField, TextField, type Vis } from "@/design/ui";
import { UploadTile, VisibilityMenu } from "@/design/interactive";
import { TEAM_SIZES, YEARS } from "@/lib/business";
import { BizFrame, panel } from "../../BizFrame";
import { saveIdentity, type FormState } from "../../actions";

type V = { name: string; brand: string; website: string; websiteVis: Vis; email: string; emailVis: Vis; phone: string; phoneVis: Vis; contact: string; contactVis: Vis; established: string; teamSize: string; hasLogo: boolean; hasCover: boolean };

function WithVis({ children, name, value }: { children: ReactNode; name: string; value: Vis }) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
      <div className="min-w-0 flex-1">{children}</div>
      <div className="sm:pt-1"><VisibilityMenu name={name} value={value} /></div>
    </div>
  );
}

export function IdentityForm({ id, setup, crumb, primary, v }: { id: string; setup: boolean; crumb: string; primary: boolean; v: V }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveIdentity.bind(null, id, setup), null);
  const e = state?.errors ?? {};
  const sv = state?.values;
  const val = <K extends keyof V>(k: K) => (sv?.[k as string] ?? v[k]) as V[K];
  const n = Object.keys(e).length;
  return (
    <BizFrame crumb={crumb} title="Identity" mobileTitle="Identity" formId="biz-identity" pending={pending} setup={setup} sections={{ id, current: "identity" }} width="lg">
      <form id="biz-identity" action={action} className={panel} noValidate>
        {n > 0 && <Alert tone="error" title={n === 1 ? "1 thing needs your attention" : `${n} things need your attention`}>{Object.values(e).join(" ")}</Alert>}
        <div className="grid gap-4 sm:grid-cols-[200px_1fr]">
          <UploadTile label={v.hasLogo ? "Replace logo" : "Logo"} hint={v.hasLogo ? "Logo added · JPG or PNG · up to 5 MB" : "JPG or PNG · up to 5 MB"} accept="image/jpeg,image/png" purpose="business_logo" name="logoDoc" />
          <UploadTile label={v.hasCover ? "Replace cover image" : "Cover image"} hint={v.hasCover ? "Cover added · JPG or PNG · up to 5 MB" : "Wide image of your shop, products or work · JPG or PNG · up to 5 MB"} accept="image/jpeg,image/png" purpose="business_cover" name="coverDoc" />
        </div>
        <p className="t-caption -mt-3 text-text-secondary">Files are checked before they appear publicly.</p>
        <div className="grid gap-6 sm:grid-cols-2 sm:gap-4">
          <TextField id="name" label="Business / enterprise name" defaultValue={val("name")} error={e.name} maxLength={120} />
          <TextField id="brand" label="Brand / trade name" required={false} defaultValue={val("brand")} maxLength={120} />
        </div>
        <WithVis name="websiteVis" value={val("websiteVis")}><TextField id="website" label="Website" required={false} defaultValue={val("website").replace(/^https?:\/\//, "")} error={e.website} inputMode="url" placeholder="example.in" /></WithVis>
        <WithVis name="emailVis" value={val("emailVis")}><TextField id="email" type="email" label="Business email" required={false} defaultValue={val("email")} error={e.email} /></WithVis>
        <WithVis name="phoneVis" value={val("phoneVis")}><TextField id="phone" type="tel" label="Business phone" required={false} defaultValue={val("phone")} error={e.phone} inputMode="tel" /></WithVis>
        <WithVis name="contactVis" value={val("contactVis")}><TextField id="contact" label="Contact person" required={false} defaultValue={val("contact")} maxLength={120} /></WithVis>
        <div className="grid gap-6 sm:grid-cols-2 sm:gap-4">
          <SelectField key={`established:${sv?.established ?? ""}`} id="established" label="Established" required={false} placeholder="Select year" options={YEARS} defaultValue={val("established")} />
          <SelectField key={`teamSize:${sv?.teamSize ?? ""}`} id="teamSize" label="Team size" required={false} placeholder="Select" options={TEAM_SIZES} defaultValue={val("teamSize")} />
        </div>
        {primary && <p className="t-body-s flex items-center gap-2 text-text-secondary"><Icon name="star" size={16} />This is your primary business. Change in My businesses.</p>}
      </form>
    </BizFrame>
  );
}
