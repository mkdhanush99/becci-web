// Figma N1 · Digital presence (13:9 desktop, 37:4547 mobile list, 13:653 add-link sheet).
import { requireMember } from "@/lib/auth";
import { listBusinesses } from "@/lib/business-server";
import { readBdp } from "@/lib/member-data";
import type { StoredLink } from "@/lib/presence";
import type { Vis } from "@/design/ui";
import { PresenceView, type Row } from "./PresenceView";

export const metadata = { title: "Digital presence · BECCI Digital Passport" };

export default async function Presence({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const onboarding = (await searchParams).from === "onboarding";
  const me = await requireMember();
  const biz = (await listBusinesses(me.id)).filter((b) => !b.archivedAt);
  const links = (readBdp(me.data).presence as StoredLink[] | undefined) ?? [];
  const owner = (id: string) => (id === "me" ? "Me (personal)" : biz.find((b) => b.id === id)?.name ?? "Archived business");
  const rows: Row[] = [
    ...biz.filter((b) => b.d.website).map((b) => ({ id: `biz:${b.id}`, platform: "website" as const, display: b.d.website!.replace(/^https?:\/\//, ""), label: "", belongsTo: b.id, owner: b.name, vis: (b.d.websiteVis ?? "public") as Vis, fromBusiness: true, value: "" })),
    ...links.map((l) => ({ id: l.id, platform: l.platform, display: l.display, label: l.label, belongsTo: l.belongsTo, owner: owner(l.belongsTo), vis: l.vis, fromBusiness: false, value: l.platform === "whatsapp" ? "" : l.url })),
  ];
  return <PresenceView onboarding={onboarding} rows={rows} owners={[{ value: "me", label: "Me (personal)" }, ...biz.map((b) => ({ value: b.id, label: b.name }))]} />;
}
