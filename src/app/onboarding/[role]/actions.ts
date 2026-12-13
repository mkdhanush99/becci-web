"use server";
import { db } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { PROFILE_SCHEMAS, profileQueue, sanitizeProfile, validateProfileStep } from "@/lib/profiles";
import { isRole } from "@/lib/bdp";
import { getOff } from "@/lib/visibility-server";
import { onboardingAfter, schemaFor } from "@/lib/visibility";


/** Save one step (save-and-continue). Returns the next URL; data is merged, never deleted. */
export async function saveProfileStep(role: string, stepIdx: number, values: Record<string, unknown>, draft = false) {
  const m = await requireMember();
  const off = await getOff();
  // Only the questions BECCI has switched on; the step index follows the visible steps.
  const schema = isRole(role) && PROFILE_SCHEMAS[role] ? schemaFor(role, off) : undefined;
  const step = schema?.steps[stepIdx];
  if (!schema || !step) return { error: "Unknown step." };
  if (!draft) {
    const errors = validateProfileStep(step, values);
    if (Object.keys(errors).length) return { errors };
  }
  const data = JSON.parse(m.data || "{}");
  const bdp = (data.bdp ??= {});
  const profiles = (bdp.profiles ??= {});
  const prof = (profiles[role] ??= { done: [] as string[] });
  Object.assign(prof, sanitizeProfile(step, values));
  if (!draft && !prof.done.includes(step.key)) prof.done.push(step.key);
  prof.updatedAt = new Date().toISOString();
  await db.member.update({ where: { id: m.id }, data: { data: JSON.stringify(data) } });
  if (draft) return { saved: true };
  if (stepIdx + 1 < schema.steps.length) return { next: `/onboarding/${role}?step=${stepIdx + 2}` };
  // Only the primary role is asked during onboarding; other roles are added later from My profile.
  const primary = profileQueue(bdp.roles ?? [], bdp.primaryRole ?? "")[0];
  if (role !== primary) return { next: "/profile?tab=profile" };
  return { next: onboardingAfter("profile", off, primary) };
}
