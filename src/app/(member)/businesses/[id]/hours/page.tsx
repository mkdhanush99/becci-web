// J1 · Operating hours (Figma page 08: 12:711 desktop, 37:3155 mobile — pattern-matched; unverified against Figma PNG).
import { defaultHours } from "@/lib/business";
import { loadBiz } from "../load";
import { HoursForm } from "./HoursForm";

export default async function HoursPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ setup?: string }> }) {
  const { b, crumb } = await loadBiz(params, searchParams);
  return <HoursForm id={b.id} crumb={crumb("Operating hours")} initial={b.d.hours ?? defaultHours()} />;
}
