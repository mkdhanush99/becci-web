"use server";
// P1 privacy overview — section-level visibility. Sensitive items are locked server-side (cannot be set here at all).
import { revalidatePath } from "next/cache";
import { saveBusinessData } from "@/lib/save-json";
import { redirect } from "next/navigation";
import { ensurePassport } from "@/lib/passport";
import { db } from "@/lib/db";
import { audit, requireMember } from "@/lib/auth";
import { updateBdp } from "@/lib/member-data";
import type { Vis } from "@/design/ui";

export type PrivacyInput = {
  headline: Vis; education: Vis; skills: Vis; mobile: Vis; email: Vis; photo: Vis;
  businesses: Record<string, { visibility: Vis; contact: Vis }>;
};
const pick = (v: unknown, allowed: Vis[], d: Vis): Vis => (allowed.includes(v as Vis) ? (v as Vis) : d);

export async function savePrivacy(input: PrivacyInput) {
  const me = await requireMember();
  const p = {
    headline: pick(input?.headline, ["public", "members"], "public"),
    education: pick(input?.education, ["public", "members", "private"], "public"),
    skills: pick(input?.skills, ["public", "members", "private"], "public"),
    mobile: pick(input?.mobile, ["request", "private"], "request"),
    email: pick(input?.email, ["request", "private"], "private"),
    photo: pick(input?.photo, ["public", "members"], "members"), // members only unless the member opts in
  };
  await updateBdp(me.id, (b) => ({ ...b, privacy: { ...((b.privacy as object) ?? {}), ...p } }));
  // Keep the legacy contact-request setting in step (approval = on request, masked = private).
  await db.member.update({ where: { id: me.id }, data: { mobileVis: p.mobile === "request" ? "approval" : "masked", emailVis: p.email === "request" ? "approval" : "masked" } });
  const owned = await db.business.findMany({ where: { memberId: me.id, archivedAt: null } });
  for (const b of owned) {
    const x = input?.businesses?.[b.id];
    if (!x) continue;
    const d = JSON.parse(b.data || "{}");
    const contact = pick(x.contact, ["request", "private"], "request");
    await saveBusinessData(b.id, b.data, { ...d, emailVis: contact, phoneVis: contact }, { visibility: pick(x.visibility, ["public", "members"], "public") });
  }
  await audit(me.id, "privacy.update", `member ${me.id}`);
  revalidatePath("/settings/privacy", "layout");
  return { ok: true as const };
}

/** P3 — one step: public / BECCI members only / hidden, then back to the overview. */
export async function setProfileVisibility(mode: "public" | "members" | "hidden") {
  if (!["public", "members", "hidden"].includes(mode)) return;
  const me = await requireMember();
  const p = await ensurePassport(me);
  await db.passport.update({ where: { id: p.id }, data: mode === "hidden" ? { status: "hidden" } : { status: "live", audience: mode } });
  await audit(me.id, `passport.visibility_${mode}`, `passport ${p.id}`);
  revalidatePath("/settings/privacy", "layout");
  redirect("/settings/privacy");
}
