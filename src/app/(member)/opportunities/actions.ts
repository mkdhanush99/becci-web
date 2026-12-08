"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { audit, requireMember } from "@/lib/auth";
import type { OppActivity } from "@/lib/opportunities";
import { headers } from "next/headers";
import { memberConfirmSubmitted, memberReportOutcome, recordSchemeEvent, schemeIdOf } from "@/lib/scheme-tracking";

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
  const sid = schemeIdOf(id);
  if (sid) await recordSchemeEvent({ memberId: me.id, schemeId: sid, type: exists ? "unbookmark" : "bookmark", source: "list", ua: (await headers()).get("user-agent") });
  revalidatePath("/opportunities");
  return { ok: true as const, saved: !exists, savedIds: next };
}

/** The member opened the official portal. This is not an application: it is shown as "Opened official portal". */
export async function markOpportunityOpened(oppId: string, title: string) {
  const me = await requireMember();
  const id = String(oppId ?? "").slice(0, 80);
  if (!id) return { error: "Invalid opportunity." };

  let parsed: { reg?: Record<string, unknown>; bdp?: Record<string, unknown> } = {};
  try { parsed = JSON.parse(me.data || "{}"); } catch { parsed = {}; }
  const bdp = parsed.bdp ?? {};
  const act: OppActivity[] = Array.isArray(bdp.opportunityActivity) ? (bdp.opportunityActivity as OppActivity[]) : [];
  if (act[0]?.id === id && act[0].action !== "saved" && Date.now() - Date.parse(act[0].at) < 60e3) return { ok: true as const }; // double click
  const nextAct: OppActivity[] = [{ id, title: String(title).slice(0, 140), action: "opened" as const, at: new Date().toISOString() }, ...act].slice(0, 30);

  await db.member.update({
    where: { id: me.id },
    data: { data: JSON.stringify({ ...parsed, bdp: { ...bdp, opportunityActivity: nextAct } }) },
  });
  await audit(me.id, "opportunity.portal_opened", id);
  revalidatePath("/opportunities");
  return { ok: true as const };
}

/** Member confirms they submitted an application on the official portal (stored as a member confirmation). */
export async function confirmSchemeSubmitted(oppId: string, reference: string) {
  const me = await requireMember();
  const sid = schemeIdOf(oppId);
  if (!sid) return { error: "Only government schemes are tracked." };
  const r = await memberConfirmSubmitted(me.id, sid, String(reference ?? ""));
  if ("ok" in r) { await audit(me.id, "scheme.member_confirmed_submitted", `scheme:${sid}`); revalidatePath(`/opportunities/scheme:${sid}`); }
  return r;
}

/** Member reports the decision on their application (stored as a member-reported outcome). */
export async function reportSchemeOutcome(oppId: string, outcome: string) {
  const me = await requireMember();
  const sid = schemeIdOf(oppId);
  if (!sid || (outcome !== "approved" && outcome !== "rejected")) return { error: "Invalid outcome." };
  const r = await memberReportOutcome(me.id, sid, outcome);
  if ("ok" in r) { await audit(me.id, `scheme.member_reported_${outcome}`, `scheme:${sid}`); revalidatePath(`/opportunities/scheme:${sid}`); }
  return r;
}
