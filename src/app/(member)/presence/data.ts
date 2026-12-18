import "server-only";
import { listBusinesses } from "@/lib/business-server";
import { readBdp } from "@/lib/member-data";
import type { StoredLink } from "@/lib/presence";
import type { Vis } from "@/design/ui";
import type { Row } from "./PresenceView";

/** Presence rows and owners for a member (business websites + personal links). Used by /presence and the onboarding step. */
export async function loadPresence(me: { id: string; data: string }) {
  const biz = (await listBusinesses(me.id)).filter((b) => !b.archivedAt);
  const links = (readBdp(me.data).presence as StoredLink[] | undefined) ?? [];
  const owner = (id: string) => (id === "me" ? "Me (personal)" : biz.find((b) => b.id === id)?.name ?? "Archived business");
  const rows: Row[] = [
    ...biz.filter((b) => b.d.website).map((b) => ({ id: `biz:${b.id}`, platform: "website" as const, display: b.d.website!.replace(/^https?:\/\//, ""), label: "", belongsTo: b.id, owner: b.name, vis: (b.d.websiteVis ?? "public") as Vis, fromBusiness: true, value: "" })),
    ...links.map((l) => ({ id: l.id, platform: l.platform, display: l.display, label: l.label, belongsTo: l.belongsTo, owner: owner(l.belongsTo), vis: l.vis, fromBusiness: false, value: l.platform === "whatsapp" ? "" : l.url })),
  ];
  return { rows, owners: [{ value: "me", label: "Me (personal)" }, ...biz.map((b) => ({ value: b.id, label: b.name }))] };
}
