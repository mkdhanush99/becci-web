"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { audit, requireMember } from "@/lib/auth";
import type { OppActivity } from "@/lib/opportunities";

export async function toggleSavedOpportunity(oppId: string, title: string) {
  const me = await requireMember();
  const id = String(oppId ?? "").slice(0, 80);
  if (!id) return { error: "Invalid opportunity." };

  let parsed: { reg?: Record<string, unknown>; bdp?: Record<string, unknown> } = {};
  try { parsed = JSON.parse(me.data || "{}"); } catch { parsed = {}; }
  const bdp = parsed.bdp ?? {};
  const current = Array.isArray(bdp.savedOpportunities) ? bdp.savedOpportunities.filter((x): x is string => typeof x === "string") : [];
  const exists = current.includes(id);
  const next = exists ? current.filter((x) => x !== id) : [...current, id];

  const act: OppActivity[] = Array.isArray(bdp.opportunityActivity) ? (bdp.opportunityActivity as OppActivity[]) : [];
  const nextAct = exists
    ? act
    : [{ id, title: String(title).slice(0, 140), action: "saved" as const, at: new Date().toISOString() }, ...act].slice(0, 30);

  await db.member.update({
    where: { id: me.id },
    data: { data: JSON.stringify({ ...parsed, bdp: { ...bdp, savedOpportunities: next, opportunityActivity: nextAct } }) },
  });
  await audit(me.id, exists ? "opportunity.unsaved" : "opportunity.saved", id);
  revalidatePath("/opportunities");
  return { ok: true as const, saved: !exists, savedIds: next };
}

export async function markOpportunityApplied(oppId: string, title: string) {
  const me = await requireMember();
  const id = String(oppId ?? "").slice(0, 80);
  if (!id) return { error: "Invalid opportunity." };

  let parsed: { reg?: Record<string, unknown>; bdp?: Record<string, unknown> } = {};
  try { parsed = JSON.parse(me.data || "{}"); } catch { parsed = {}; }
  const bdp = parsed.bdp ?? {};
  const act: OppActivity[] = Array.isArray(bdp.opportunityActivity) ? (bdp.opportunityActivity as OppActivity[]) : [];
  const nextAct: OppActivity[] = [{ id, title: String(title).slice(0, 140), action: "applied" as const, at: new Date().toISOString() }, ...act].slice(0, 30);

  await db.member.update({
    where: { id: me.id },
    data: { data: JSON.stringify({ ...parsed, bdp: { ...bdp, opportunityActivity: nextAct } }) },
  });
  await audit(me.id, "opportunity.applied", id);
  revalidatePath("/opportunities");
  return { ok: true as const };
}
