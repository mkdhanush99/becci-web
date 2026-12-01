"use server";
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { audit, requireMember } from "@/lib/auth";

const clean = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

export async function inviteVisitor(payload: { name: string; mobile: string; note?: string }) {
  const me = await requireMember();
  const name = clean(payload.name, 100);
  const mobile = String(payload.mobile ?? "").replace(/\D/g, "").slice(-10);
  if (name.length < 2) return { error: "Enter the visitor's full name." };
  if (!/^[6-9]\d{9}$/.test(mobile)) return { error: "Enter a valid 10-digit Indian mobile number." };
  if (mobile === me.mobile) return { error: "You cannot invite yourself." };

  const existingMember = await db.member.findFirst({ where: { mobile, status: { notIn: ["OTP_PENDING", "DRAFT"] } } });
  if (existingMember) return { error: "This person is already registered with BECCI." };

  const today = await db.invitation.count({ where: { inviterId: me.id, createdAt: { gt: new Date(Date.now() - 86400_000) } } });
  if (today >= 20) return { error: "Daily invitation limit reached." };

  const inv = await db.invitation.upsert({
    where: { inviterId_mobile: { inviterId: me.id, mobile } },
    update: { name },
    create: { inviterId: me.id, name, mobile, token: randomBytes(9).toString("base64url") },
  });

  if (payload.note) {
    let parsed: { reg?: Record<string, unknown>; bdp?: Record<string, unknown> } = {};
    try { parsed = JSON.parse(me.data || "{}"); } catch { parsed = {}; }
    const bdp = parsed.bdp ?? {};
    const vNotes = (bdp.visitorNotes && typeof bdp.visitorNotes === "object" ? bdp.visitorNotes : {}) as Record<string, { note: string; followUpDate: string }>;
    vNotes[String(inv.id)] = { note: clean(payload.note, 300), followUpDate: "" };
    await db.member.update({ where: { id: me.id }, data: { data: JSON.stringify({ ...parsed, bdp: { ...bdp, visitorNotes: vNotes } }) } });
  }

  await audit(me.id, "visitor.invite", `${inv.id} (${name})`);
  revalidatePath("/visitors");
  revalidatePath("/admin/visitors");
  return { ok: true as const };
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
