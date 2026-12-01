"use server";
import { revalidatePath } from "next/cache";
import { audit, requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseConnectionNotes } from "@/lib/connections";

export async function saveConnectionNote(
  peerId: string,
  input: { note: string; followUpDate: string; tag: string; saved: boolean },
) {
  const me = await requireMember();
  const targetId = peerId.trim();
  if (!targetId || targetId === me.id) return { error: "Invalid member selected." };

  const peer = await db.member.findUnique({ where: { id: targetId }, select: { id: true } });
  if (!peer) return { error: "Member not found." };

  const m = await db.member.findUnique({ where: { id: me.id }, select: { data: true } });
  const data = JSON.parse(m?.data || "{}") as Record<string, unknown>;
  const bdp = ((data.bdp as Record<string, unknown> | undefined) ?? {});
  const notes = parseConnectionNotes(m?.data || "{}");

  notes[targetId] = {
    note: input.note.trim().slice(0, 600),
    followUpDate: input.followUpDate.trim().slice(0, 20),
    tag: input.tag.trim().slice(0, 40),
    saved: Boolean(input.saved),
    updatedAt: new Date().toISOString(),
  };

  bdp.connectionNotes = notes;
  data.bdp = bdp;
  await db.member.update({ where: { id: me.id }, data: { data: JSON.stringify(data) } });
  await audit(me.id, "connection.note_save", targetId);
  revalidatePath("/connections");
  return { ok: true as const };
}

export async function removeConnectionNote(peerId: string) {
  const me = await requireMember();
  const targetId = peerId.trim();
  if (!targetId) return { error: "Invalid member." };

  const m = await db.member.findUnique({ where: { id: me.id }, select: { data: true } });
  const data = JSON.parse(m?.data || "{}") as Record<string, unknown>;
  const bdp = ((data.bdp as Record<string, unknown> | undefined) ?? {});
  const notes = parseConnectionNotes(m?.data || "{}");
  delete notes[targetId];
  bdp.connectionNotes = notes;
  data.bdp = bdp;

  await db.member.update({ where: { id: me.id }, data: { data: JSON.stringify(data) } });
  await audit(me.id, "connection.note_remove", targetId);
  revalidatePath("/connections");
  return { ok: true as const };
}
