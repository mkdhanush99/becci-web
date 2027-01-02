// Figma P1 · Privacy overview (20:16 desktop, 39:1087 mobile) + P2 field visibility menu (20:447 / 39:1328).
import { requireMember } from "@/lib/auth";
import { listBusinesses } from "@/lib/business-server";
import { readBdp } from "@/lib/member-data";
import { ensurePassport } from "@/lib/passport";
import { maskMobile } from "@/lib/bdp";
import type { Vis } from "@/design/ui";
import { PrivacyForm } from "./PrivacyForm";

export const metadata = { title: "Privacy · BECCI Digital Passport" };

export default async function Privacy() {
  const me = await requireMember();
  const bdp = readBdp(me.data);
  const pr = (bdp.privacy ?? {}) as Record<string, Vis>;
  const p = await ensurePassport(me);
  const biz = (await listBusinesses(me.id)).filter((b) => !b.archivedAt);
  const roles = (bdp.roles as string[] | undefined) ?? [];
  const profiles = (bdp.profiles ?? {}) as Record<string, Record<string, unknown>>;
  const skills = Object.values(profiles).flatMap((x) => (Array.isArray(x.skills) ? x.skills : [])).length;
  const asp = ((bdp.aspirations as string[] | undefined) ?? []).length;
  const passport = p.status === "hidden" ? "hidden" : p.audience === "members" ? "members" : "public";
  return <PrivacyForm
    passport={passport}
    person={{ name: me.name, mobile: maskMobile(me.mobile), email: me.email || "Not added", roles: roles.length, education: profiles.student?.institution ? String(profiles.student.institution) : null, skills, asp, networkingSet: !!bdp.networking, hasPhoto: !!(bdp.photo as { id?: string } | undefined)?.id }}
    initial={{ headline: pr.headline ?? "public", education: pr.education ?? "public", skills: pr.skills ?? "public", mobile: pr.mobile ?? "request", email: pr.email ?? "private", photo: pr.photo === "public" ? "public" : "members",
      businesses: Object.fromEntries(biz.map((b) => [b.id, { visibility: (b.visibility === "members" ? "members" : "public") as Vis, contact: ((b.d.emailVis === "private" ? "private" : "request")) as Vis }])) }}
    businesses={biz.map((b) => ({ id: b.id, name: b.name, regs: Object.keys(b.d.regs ?? {}).length, hasPan: !!b.d.regs?.pan }))} />;
}
