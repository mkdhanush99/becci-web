// K1/K2 · Locations and service area (Figma page 08: 37:1981 desktop, 12:1322 mobile — pattern-matched; unverified against Figma PNG).
import { loadBiz } from "../load";
import { LocationsForm } from "./LocationsForm";

export default async function LocationsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ setup?: string }> }) {
  const { me, b, crumb } = await loadBiz(params, searchParams);
  const reg = (() => { try { return JSON.parse(me.data || "{}").reg ?? {}; } catch { return {}; } })();
  return (
    <LocationsForm
      id={b.id}
      crumb={crumb("Locations & service area")}
      initialLocations={b.d.locations ?? []}
      initialServiceArea={b.d.serviceArea ?? { scope: "premises", places: [], delivery: false, vis: "public" }}
      defaultState={typeof reg.state === "string" ? reg.state : "Telangana"}
      defaultDistrict={typeof reg.district === "string" ? reg.district : ""}
    />
  );
}
