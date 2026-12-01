// Figma O4 · Scope and visibility of preferences (37:4101 desktop, 13:585 mobile).
import { requireMember } from "@/lib/auth";
import { readBdp } from "@/lib/member-data";
import { scopes, type Networking } from "@/lib/presence";
import { ScopeForm } from "./ScopeForm";

export default async function Scope() {
  const me = await requireMember();
  const n = (readBdp(me.data).networking as Networking | undefined) ?? {};
  const reg = JSON.parse(me.data || "{}").reg ?? {};
  return <ScopeForm options={scopes(reg.district ?? "", reg.state ?? "")} initial={{ scope: n.scope ?? "", offerVis: n.offerVis ?? "public", seekVis: n.seekVis ?? "members", availabilityVis: n.availabilityVis ?? "public" }} />;
}
