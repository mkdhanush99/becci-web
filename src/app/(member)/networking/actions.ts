"use server";
// O1–O4 networking preferences. Lists are restricted to BECCI master data. Audited.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { audit, requireMember } from "@/lib/auth";
import { updateBdp } from "@/lib/member-data";
import { AVAILABILITY, OFFER, SEEK, onlyFrom, scopes, type Networking } from "@/lib/presence";
import type { Vis } from "@/design/ui";

const VIS: Vis[] = ["public", "members", "private"];
const vis = (v: unknown, d: Vis): Vis => (VIS.includes(v as Vis) ? (v as Vis) : d);

async function patch(fn: (n: Networking) => Networking, action: string) {
  const me = await requireMember();
  await updateBdp(me.id, (b) => ({ ...b, networking: fn((b.networking as Networking) ?? {}) }));
  await audit(me.id, action, `member ${me.id}`);
  revalidatePath("/networking", "layout");
}

export async function saveOfferSeek(input: { offer: string[]; offerOn: boolean; offerVis: string; seek: string[]; seekOn: boolean; seekVis: string }) {
  await patch((n) => ({ ...n, offer: onlyFrom(input.offer, OFFER), offerOn: !!input.offerOn, offerVis: vis(input.offerVis, "public"),
    seek: onlyFrom(input.seek, SEEK), seekOn: !!input.seekOn, seekVis: vis(input.seekVis, "members") }), "networking.offer_seek");
  return { ok: true as const };
}
export async function saveAvailability(input: { availability: string[] }) {
  await patch((n) => ({ ...n, availability: onlyFrom(input.availability, AVAILABILITY) }), "networking.availability");
  redirect("/networking");
}
export async function saveScope(input: { scope: string; offerVis: string; seekVis: string; availabilityVis: string }) {
  const ok = scopes("", "").some((s) => s.value === input.scope);
  await patch((n) => ({ ...n, scope: ok ? input.scope : n.scope, offerVis: vis(input.offerVis, "public"), seekVis: vis(input.seekVis, "members"), availabilityVis: vis(input.availabilityVis, "public") }), "networking.scope");
  redirect("/networking");
}
