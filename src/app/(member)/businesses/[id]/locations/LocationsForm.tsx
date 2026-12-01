"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, EmptyState, Icon, SelectField, TextField, TrustNote, VisibilityPill, type Vis } from "@/design/ui";
import { Checkbox, Chip, Dialog, Radio, Toast, VisibilityMenu } from "@/design/interactive";
import {
  LOCATION_KINDS, LOCATION_SHOW, MAX_LOCATIONS, MAX_PLACES, SERVICE_SCOPES,
  kindLabel, locationLine,
  type BizLocation, type BizServiceArea, type LocationKind, type LocationShow, type PlaceVis, type ServiceScope,
} from "@/lib/business";
import { DISTRICTS, INDIAN_STATES } from "@/lib/regform";
import { BizFrame, panel } from "../../BizFrame";
import { removeLocation, saveLocation, saveServiceArea } from "../../actions";

const VIS_ALLOWED: Vis[] = ["public", "members", "private"];
const TOP_STATES = ["Telangana", "Andhra Pradesh"];
const ALL_STATES = [...TOP_STATES, ...INDIAN_STATES.filter((s) => !TOP_STATES.includes(s))];

export function LocationsForm({
  id, crumb, initialLocations, initialServiceArea, defaultState, defaultDistrict,
}: {
  id: string; crumb: string; initialLocations: BizLocation[]; initialServiceArea: BizServiceArea;
  defaultState: string; defaultDistrict: string;
}) {
  const router = useRouter();
  const [locs, setLocs] = useState<BizLocation[]>(initialLocations);
  const [sa, setSa] = useState<BizServiceArea>(initialServiceArea);
  const [placeInput, setPlaceInput] = useState("");
  const [showAllStates, setShowAllStates] = useState(sa.places.some((p) => !TOP_STATES.includes(p)));
  const [saErr, setSaErr] = useState<Record<string, string>>({});

  // Location dialog state
  const blankLoc = (): BizLocation => ({
    id: "", name: "", kind: "shop", line1: "", area: "", city: "", district: defaultDistrict,
    state: INDIAN_STATES.includes(defaultState) ? defaultState : "Telangana", pin: "", show: "area", vis: "public",
  });
  const [edit, setEdit] = useState<BizLocation | null>(null);
  const [locErr, setLocErr] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const openNew = () => { setEdit(blankLoc()); setLocErr({}); };
  const openEdit = (l: BizLocation) => { setEdit({ ...l }); setLocErr({}); };

  const submitLoc = () => edit && start(async () => {
    const res = await saveLocation(id, edit);
    if ("errors" in res && res.errors) { setLocErr(res.errors); return; }
    if ("locations" in res && res.locations) setLocs(res.locations);
    setEdit(null);
    setToast("becameHome" in res && res.becameHome
      ? "Saved as home-based — residential address details were removed for privacy."
      : "Location saved");
    router.refresh();
  });

  const deleteLoc = () => edit?.id && start(async () => {
    const res = await removeLocation(id, edit.id);
    if ("locations" in res && res.locations) setLocs(res.locations);
    setEdit(null);
    setToast("Location removed");
    router.refresh();
  });

  const addLocalPlace = () => {
    const v = placeInput.trim();
    if (!v || sa.places.includes(v) || sa.places.length >= MAX_PLACES) return;
    setSa((p) => ({ ...p, places: [...p.places, v] }));
    setPlaceInput("");
    setSaErr((e) => ({ ...e, places: "" }));
  };

  const toggleState = (st: string) => {
    setSa((p) => ({
      ...p,
      places: p.places.includes(st) ? p.places.filter((x) => x !== st) : p.places.length < MAX_PLACES ? [...p.places, st] : p.places,
    }));
    setSaErr((e) => ({ ...e, places: "" }));
  };

  const submitSa = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const res = await saveServiceArea(id, sa);
      if ("errors" in res && res.errors) { setSaErr(res.errors); return; }
      if ("serviceArea" in res && res.serviceArea) setSa(res.serviceArea);
      setSaErr({});
      setToast("Service area saved");
      router.refresh();
    });
  };

  const stateDistricts = edit ? (DISTRICTS[edit.state] ?? []) : [];

  return (
    <BizFrame crumb={crumb} title="Locations and service area" lead="Show customers where your business operates and the areas you serve."
      mobileTitle="Locations" formId="biz-service-area" pending={pending} sections={{ id, current: "locations" }}>
      <TrustNote>
        Only business premises are shown on your Passport. Your residential address is always kept private — if you work from home, visitors only see your district and state.
      </TrustNote>

      <section className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="t-h3 text-text-primary">Business locations</h2>
            <p className="t-body-s text-text-secondary">Shops, workshops, offices, or home-based work.</p>
          </div>
          {locs.length < MAX_LOCATIONS && (
            <Button type="button" variant="secondary" iconLeft="plus" onClick={openNew}>Add location</Button>
          )}
        </div>

        {locs.length === 0 ? (
          <EmptyState icon="map-pin" title="No locations added yet"
            action={<Button type="button" variant="secondary" iconLeft="plus" onClick={openNew}>Add your first location</Button>}>
            Add a shop, office, workshop, or mark that you work from home.
          </EmptyState>
        ) : (
          <ul className="divide-y divide-border-subtle rounded-ds-lg border border-border-default bg-bg-surface">
            {locs.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center gap-3 px-4 py-4">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-ds-md bg-bg-accent-soft text-text-accent">
                  <Icon name={l.kind === "home" ? "home" : "map-pin"} size={20} />
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <p className="t-body-m-strong text-text-primary">{locationLine(l)}</p>
                  <p className="t-caption text-text-secondary">{kindLabel(l.kind)}</p>
                </div>
                <VisibilityPill mode={l.vis} chevron={false} />
                <button type="button" onClick={() => openEdit(l)} className="t-label-m min-h-11 px-2 text-text-accent hover:underline">
                  Edit<span className="sr-only"> {l.name || kindLabel(l.kind)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <form id="biz-service-area" onSubmit={submitSa} className={panel} noValidate>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="t-h3 text-text-primary">Service area</h2>
            <p className="t-body-s text-text-secondary">Where customers can buy from you or book your service.</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="t-body-s text-text-secondary">On Passport</span>
            <VisibilityMenu value={sa.vis as Vis} allowed={VIS_ALLOWED} onChange={(v) => setSa((p) => ({ ...p, vis: v as PlaceVis }))} />
          </div>
        </div>

        <fieldset className="flex flex-col gap-1">
          <legend className="sr-only">Service area scope</legend>
          {SERVICE_SCOPES.map((s) => (
            <Radio key={s.value} name="serviceScope" value={s.value} label={s.label} sub={s.sub}
              checked={sa.scope === s.value} onChange={() => { setSa((p) => ({ ...p, scope: s.value as ServiceScope, places: s.value === p.scope ? p.places : [] })); setSaErr({}); }} />
          ))}
        </fieldset>
        {saErr.scope && <p className="t-caption flex items-center gap-1 text-status-error"><Icon name="alert-circle" size={16} />{saErr.scope}</p>}

        {sa.scope === "local" && (
          <div className="flex flex-col gap-3 rounded-ds-md border border-border-default bg-bg-subtle p-4">
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-0 flex-1">
                <TextField id="localPlace" label="Town, locality or district" required={false} maxLength={60}
                  placeholder="e.g. Hyderabad, Secunderabad, Warangal" value={placeInput}
                  onChange={(e) => setPlaceInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addLocalPlace(); } }}
                  error={saErr.places || null} />
              </div>
              <Button type="button" variant="secondary" onClick={addLocalPlace} disabled={!placeInput.trim() || sa.places.length >= MAX_PLACES}>Add</Button>
            </div>
            {sa.places.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {sa.places.map((p) => (
                  <Chip key={p} label={`${p} ×`} selected onToggle={() => setSa((s) => ({ ...s, places: s.places.filter((x) => x !== p) }))} />
                ))}
              </div>
            )}
          </div>
        )}

        {sa.scope === "state" && (
          <div className="flex flex-col gap-3 rounded-ds-md border border-border-default bg-bg-subtle p-4">
            <p className="t-label-m text-text-primary">Select states you serve</p>
            <div className="flex flex-wrap gap-2">
              {(showAllStates ? ALL_STATES : TOP_STATES).map((st) => (
                <Chip key={st} label={st} selected={sa.places.includes(st)} onToggle={() => toggleState(st)} />
              ))}
            </div>
            {!showAllStates && (
              <button type="button" onClick={() => setShowAllStates(true)} className="t-label-s self-start text-text-accent hover:underline">
                Show all Indian states
              </button>
            )}
            {saErr.places && <p className="t-caption flex items-center gap-1 text-status-error"><Icon name="alert-circle" size={16} />{saErr.places}</p>}
          </div>
        )}

        {sa.scope !== "online" && (
          <Checkbox name="delivery" label="We also deliver or travel to customers" checked={sa.delivery}
            onChange={(delivery) => setSa((p) => ({ ...p, delivery }))} />
        )}
      </form>

      <Dialog open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? "Edit location" : "Add location"}
        actions={<>
          {edit?.id && <Button type="button" variant="ghost" onClick={deleteLoc} disabled={pending}>Remove</Button>}
          <Button type="button" variant="secondary" onClick={() => setEdit(null)}>Cancel</Button>
          <Button type="button" onClick={submitLoc} disabled={pending}>{pending ? "Saving…" : "Save location"}</Button>
        </>}>
        {edit && (
          <div className="flex max-h-[68vh] flex-col gap-4 overflow-y-auto pr-1">
            {locErr.form && <Alert tone="error" title={locErr.form} />}
            <SelectField id="loc-kind" label="Type of place" options={LOCATION_KINDS} value={edit.kind} error={locErr.kind || null}
              onChange={(e) => { setEdit({ ...edit, kind: e.target.value as LocationKind }); setLocErr({}); }} />

            {edit.kind === "home" ? (
              <Alert tone="info" title="Home address stays private">
                Your street, area and PIN code are not asked or shown. Visitors only see your district and state.
              </Alert>
            ) : (
              <>
                <TextField id="loc-name" label="Location name" required={false} maxLength={60} placeholder="e.g. Main shop, Begumpet branch"
                  value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
                <TextField id="loc-line1" label="Building and street" maxLength={120} placeholder="Plot or shop number, street name"
                  value={edit.line1} error={locErr.line1 || null} onChange={(e) => setEdit({ ...edit, line1: e.target.value })} />
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField id="loc-area" label="Area or locality" required={false} maxLength={80}
                    value={edit.area} onChange={(e) => setEdit({ ...edit, area: e.target.value })} />
                  <TextField id="loc-city" label="City or town" maxLength={60}
                    value={edit.city} error={locErr.city || null} onChange={(e) => setEdit({ ...edit, city: e.target.value })} />
                </div>
              </>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField id="loc-state" label="State" options={INDIAN_STATES} value={edit.state} error={locErr.state || null}
                onChange={(e) => setEdit({ ...edit, state: e.target.value, district: "" })} />
              {stateDistricts.length > 0 ? (
                <SelectField id="loc-district" label="District" placeholder="Select district" options={stateDistricts}
                  value={edit.district} error={locErr.district || null}
                  onChange={(e) => setEdit({ ...edit, district: e.target.value })} />
              ) : (
                <TextField id="loc-district" label="District" maxLength={60} value={edit.district} error={locErr.district || null}
                  onChange={(e) => setEdit({ ...edit, district: e.target.value })} />
              )}
            </div>

            {edit.kind !== "home" && (
              <>
                <div className="sm:w-1/2">
                  <TextField id="loc-pin" label="PIN code" required={false} inputMode="numeric" maxLength={6} placeholder="6 digits"
                    value={edit.pin} error={locErr.pin || null} onChange={(e) => setEdit({ ...edit, pin: e.target.value.replace(/\D/g, "").slice(0, 6) })} />
                </div>
                <fieldset className="flex flex-col gap-1">
                  <legend className="t-label-m pb-1 text-text-primary">How much to show on Passport</legend>
                  {LOCATION_SHOW.map((s) => (
                    <Radio key={s.value} name="locShow" value={s.value} label={s.label} sub={s.sub}
                      checked={edit.show === s.value} onChange={() => setEdit({ ...edit, show: s.value as LocationShow })} />
                  ))}
                </fieldset>
              </>
            )}

            <div className="flex items-center gap-3">
              <span className="t-body-s text-text-secondary">On Passport</span>
              <VisibilityMenu value={edit.vis as Vis} allowed={VIS_ALLOWED} onChange={(v) => setEdit({ ...edit, vis: v as PlaceVis })} />
            </div>
          </div>
        )}
      </Dialog>

      <Toast message={toast} onDone={() => setToast(null)} />
    </BizFrame>
  );
}
