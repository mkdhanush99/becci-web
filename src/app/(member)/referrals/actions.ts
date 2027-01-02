"use server";
// BECCI Business Growth Tracker (Signature Feature 2) — server actions.
// Every referral creation and status transition is authenticated, validated and audited.
import { revalidatePath } from "next/cache";
import { saveMemberData } from "@/lib/save-json";
import { emailMember } from "@/lib/email";
import { db } from "@/lib/db";
import { audit, requireMember } from "@/lib/auth";
import { notify } from "@/lib/people";
import { REF_STATUS, nextStatuses } from "@/lib/referrals";
import { sectionOpen } from "@/lib/levels-server";

const CLOSED = "Referrals are part of Biz Connect membership.";

const clean = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

export async function createReferral(payload: {
  toId: string; prospect: string; prospectContact: string; details: string; estValue?: number;
}) {
  const me = await requireMember();
  if (!(await sectionOpen(me, "/referrals"))) return { error: CLOSED };
  if (!payload.toId || payload.toId === me.id) return { error: "Select another BECCI member." };
  const prospect = clean(payload.prospect, 120);
  const prospectContact = clean(payload.prospectContact, 120);
  const details = String(payload.details ?? "").trim().slice(0, 800);
  const estValue = Math.max(0, Math.round(Number(payload.estValue) || 0));

  if (prospect.length < 2) return { error: "Enter the prospect or company name." };
  if (details.length < 5) return { error: "Describe what the prospect needs (at least 5 characters)." };

  const target = await db.member.findUnique({ where: { id: payload.toId }, select: { id: true } });
  if (!target) return { error: "Member not found." };

  const today = await db.referral.count({ where: { fromId: me.id, createdAt: { gt: new Date(Date.now() - 86400_000) } } });
  if (today >= 20) return { error: "Daily referral limit reached." };

  const ref = await db.referral.create({
    data: { fromId: me.id, toId: payload.toId, prospect, prospectContact, details, estValue, status: "SUBMITTED" },
  });
  await emailMember(payload.toId, "referralReceived", { from: me.name }, { entity: `ref-new:${me.id}:${prospect}` });
  await notify(payload.toId, `${me.name} sent you a referral`, `${prospect} — acknowledge in Referrals.`, "/referrals?tab=received");
  await audit(me.id, "referral.create", `referral ${ref.id} -> ${payload.toId}`);
  revalidatePath("/referrals");
  revalidatePath("/admin/referrals");
  return { ok: true as const };
}

export async function advanceReferralStatus(
  id: number,
  payload: { status: string; estValue?: number; confirmedValue?: number; orders?: number; rating?: number; feedback?: string },
) {
  const me = await requireMember();
  if (!(await sectionOpen(me, "/referrals"))) return { error: CLOSED };
  const r = await db.referral.findFirst({ where: { id, toId: me.id } });
  if (!r) return { error: "Only the receiving member can update this referral." };

  const allowed = nextStatuses(r.status);
  if (!allowed.includes(payload.status)) return { error: "Invalid status transition." };

  const data: Record<string, unknown> = { status: payload.status };
  if (payload.status === "ACKNOWLEDGED") data.ackAt = new Date();
  if (payload.status === "CLOSED") data.closedAt = new Date();

  const est = Number(payload.estValue);
  if (!Number.isNaN(est) && est > 0) data.estValue = Math.round(est);
  const conf = Number(payload.confirmedValue);
  if (!Number.isNaN(conf) && conf > 0) data.confirmedValue = Math.round(conf);
  const ord = Number(payload.orders);
  if (!Number.isNaN(ord) && ord > 0) data.orders = Math.round(ord);

  if (payload.status === "CLOSED" && !r.rating) {
    const rat = Math.round(Number(payload.rating) || 0);
    if (rat >= 1 && rat <= 5) {
      data.rating = rat;
      data.feedback = clean(payload.feedback, 300);
    }
  }

  await db.referral.update({ where: { id }, data });
  if (["WON", "LOST", "CLOSED"].includes(payload.status)) await emailMember(r.fromId, "referralClosed", { outcome: REF_STATUS[payload.status] ?? payload.status, other: me.name }, { entity: `ref:${id}:${payload.status}` });
  else await emailMember(r.fromId, "referralStatus", { status: REF_STATUS[payload.status] ?? payload.status, other: me.name }, { entity: `ref:${id}:${payload.status}` });
  await notify(r.fromId, `Referral update: ${r.prospect}`, `${me.name} marked it "${REF_STATUS[payload.status]}"`, "/referrals?tab=given");
  await audit(me.id, `referral.status:${payload.status}`, `referral ${id}`);
  revalidatePath("/referrals");
  revalidatePath("/admin/referrals");
  return { ok: true as const };
}

export async function saveReferralNote(id: number, payload: { note: string; followUpDate: string }) {
  const me = await requireMember();
  if (!(await sectionOpen(me, "/referrals"))) return { error: CLOSED };
  const r = await db.referral.findFirst({ where: { id, OR: [{ fromId: me.id }, { toId: me.id }] }, select: { id: true } });
  if (!r) return { error: "Referral not found." };

  let parsed: { reg?: Record<string, unknown>; bdp?: Record<string, unknown> } = {};
  try { parsed = JSON.parse(me.data || "{}"); } catch { parsed = {}; }
  const bdp = parsed.bdp ?? {};
  const notes = (bdp.referralNotes && typeof bdp.referralNotes === "object" ? bdp.referralNotes : {}) as Record<string, { note: string; followUpDate: string }>;

  notes[String(id)] = {
    note: String(payload.note ?? "").trim().slice(0, 400),
    followUpDate: clean(payload.followUpDate, 20),
  };

  await saveMemberData(me.id, me.data, { ...parsed, bdp: { ...bdp, referralNotes: notes } });
  await audit(me.id, "referral.note_saved", `referral ${id}`);
  revalidatePath("/referrals");
  return { ok: true as const };
}
