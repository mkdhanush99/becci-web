// Figma O3 · Availability (37:3838 desktop, 13:541 mobile).
import { requireMember } from "@/lib/auth";
import { readBdp } from "@/lib/member-data";
import type { Networking } from "@/lib/presence";
import { AvailabilityForm } from "./AvailabilityForm";

export default async function Availability() {
  const me = await requireMember();
  const n = (readBdp(me.data).networking as Networking | undefined) ?? {};
  return <AvailabilityForm initial={n.availability ?? []} />;
}
