// Figma P3 · Profile visibility + hide confirmation (39:834 desktop, 21:965 mobile).
import { requireMember } from "@/lib/auth";
import { ensurePassport } from "@/lib/passport";
import { VisibilityForm } from "./VisibilityForm";

export default async function ProfileVisibility() {
  const me = await requireMember();
  const p = await ensurePassport(me);
  return <VisibilityForm initial={p.status === "hidden" ? "hidden" : p.audience === "members" ? "members" : "public"} />;
}
