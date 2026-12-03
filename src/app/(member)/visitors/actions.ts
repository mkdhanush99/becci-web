"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { audit, requireMember } from "@/lib/auth";
import { createInvitation, deliver } from "@/lib/invitations";

const clean = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

export async function inviteVisitor(payload: { name: string; mobile: string; email?: string; eventId?: string; note?: string; channel?: string; consent?: boolean }) {
  const me = await requireMember();
  const channel = payload.channel === "sms" || payload.channel === "email" ? payload.channel : "link";
  const r = await createInvitation(me, {
    name: clean(payload.name, 100), mobile: String(payload.mobile ?? "").replace(/\D/g, "").slice(-10), email: clean(payload.email, 120),
    eventId: Number(payload.eventId) > 0 ? Number(payload.eventId) : null, note: clean(payload.note, 300), channel, consent: !!payload.consent,
  });
  if ("error" in r) return r;

  if (payload.note) {
    let parsed: { reg?: Record<string, unknown>; bdp?: Record<string, unknown> } = {};
    try { parsed = JSON.parse(me.data || "{}"); } catch { parsed = {}; }
    const bdp = parsed.bdp ?? {};
    const vNotes = (bdp.visitorNotes && typeof bdp.visitorNotes === "object" ? bdp.visitorNotes : {}) as Record<string, { note: string; followUpDate: string }>;
    vNotes[String(r.id)] = { note: clean(payload.note, 300), followUpDate: vNotes[String(r.id)]?.followUpDate ?? "" };
    await db.member.update({ where: { id: me.id }, data: { data: JSON.stringify({ ...parsed, bdp: { ...bdp, visitorNotes: vNotes } }) } });
  }
  revalidatePath("/visitors");
  revalidatePath("/admin/visitors");
  return { ok: true as const, status: r.status };
}

export async function resendInvite(id: number, channel: "sms" | "email") {
  const me = await requireMember();
  const status = await deliver(me, id, channel);
  revalidatePath("/visitors");
  return { status };
}

export async function saveVisitorFollowUp(invId: number, payload: { note: string; followUpDate: string }) {
  const me = await requireMember();
  const inv = await db.invitation.findFirst({ where: { id: invId, inviterId: me.id } });
  if (!inv) return { error: "Invitation not found." };

  let parsed: { reg?: Record<string, unknown>; bdp?: Record<string, unknown> } = {};
  try { parsed = JSON.parse(me.data || "{}"); } catch { parsed = {}; }
  const bdp = parsed.bdp ?? {};
  const vNotes = (bdp.visitorNotes && typeof bdp.visitorNotes === "object" ? bdp.visitorNotes : {}) as Record<string, { note: string; followUpDate: string }>;
  vNotes[String(invId)] = { note: clean(payload.note, 300), followUpDate: clean(payload.followUpDate, 20) };

  await db.member.update({ where: { id: me.id }, data: { data: JSON.stringify({ ...parsed, bdp: { ...bdp, visitorNotes: vNotes } }) } });
  await audit(me.id, "visitor.followup", `invitation ${invId}`);
  revalidatePath("/visitors");
  return { ok: true as const };
}
