// Figma O1–O2 · Networking: what I offer and seek (13:317 desktop, 37:4388 mobile).
import { requireMember } from "@/lib/auth";
import { readBdp } from "@/lib/member-data";
import { scopeLabel, type Networking } from "@/lib/presence";
import { OfferSeekForm } from "./OfferSeekForm";

export const metadata = { title: "Networking · BECCI Digital Passport" };

export default async function NetworkingPage() {
  const me = await requireMember();
  const n = (readBdp(me.data).networking as Networking | undefined) ?? {};
  const reg = JSON.parse(me.data || "{}").reg ?? {};
  return <OfferSeekForm n={{ offer: n.offer ?? [], offerOn: n.offerOn ?? true, offerVis: n.offerVis ?? "public", seek: n.seek ?? [], seekOn: n.seekOn ?? true, seekVis: n.seekVis ?? "members" }}
    availability={n.availability ?? []} scope={scopeLabel(n.scope, reg.district ?? "", reg.state ?? "")} />;
}
