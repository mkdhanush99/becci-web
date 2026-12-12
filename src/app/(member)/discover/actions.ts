"use server";
// Member actions for BECCI Opportunities & Schemes. Every action re-checks the session; ids are validated against the store.
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { audit, requireMember } from "@/lib/auth";
import { curatedFor, touch } from "@/lib/engine/discover";
import { istDate } from "@/lib/growth-policy";
import type { Classification } from "@/lib/engine/curate";
import type { ListRow } from "@/lib/engine/discover";

export type ForYouItem = { row: ListRow; score: number; cls: Classification; reasons: string[]; tags: string[] };

/** Runs curation for the signed-in member. The client shows "Curating opportunities for you..." only while this runs. */
export async function runCuration(fresh = false): Promise<{ items: ForYouItem[]; at: string }> {
  const me = await requireMember();
  const { items, cachedAt } = await curatedFor(me.id, { fresh });
  return { items: items.slice(0, 120).map(({ row, score, cls, reasons, tags }) => ({ row, score, cls, reasons, tags })), at: cachedAt.toISOString() };
}

async function record(id: string) {
  const rid = String(id ?? "").slice(0, 80);
  return rid ? db.engineRecord.findUnique({ where: { id: rid }, select: { id: true, hidden: true } }) : null;
}

export async function toggleSave(id: string) {
  const me = await requireMember();
  const r = await record(id);
  if (!r || r.hidden) return { error: "This record is not available." };
  const cur = await db.engineInteraction.findUnique({ where: { memberId_recordId: { memberId: me.id, recordId: r.id } }, select: { saved: true } });
  const saved = !cur?.saved;
  await touch(me.id, r.id, { saved });
  await audit(me.id, saved ? "engine.saved" : "engine.unsaved", r.id);
  revalidatePath("/discover");
  return { ok: true as const, saved };
}

export async function setInterest(id: string, interest: "interested" | "not_interested" | "") {
  const me = await requireMember();
  const r = await record(id);
  if (!r) return { error: "This record is not available." };
  const v = ["interested", "not_interested", ""].includes(interest) ? interest : "";
  await touch(me.id, r.id, { interest: v });
  await audit(me.id, "engine.interest", `${r.id}:${v || "cleared"}`);
  revalidatePath("/discover");
  return { ok: true as const, interest: v };
}

export async function saveNote(id: string, note: string) {
  const me = await requireMember();
  const r = await record(id);
  if (!r) return { error: "This record is not available." };
  await touch(me.id, r.id, { note: String(note ?? "").trim().slice(0, 2000) });
  return { ok: true as const };
}

export async function setReminder(id: string, on: string) {
  const me = await requireMember();
  const r = await record(id);
  if (!r) return { error: "This record is not available." };
  const v = String(on ?? "");
  if (v && (!/^\d{4}-\d{2}-\d{2}$/.test(v) || v < istDate())) return { error: "Choose today or a later date." };
  await touch(me.id, r.id, { remindOn: v, remindedAt: null });
  await audit(me.id, "engine.reminder", `${r.id}:${v || "cleared"}`);
  return { ok: true as const, remindOn: v };
}

export async function reportRecord(id: string, message: string) {
  const me = await requireMember();
  const r = await record(id);
  if (!r) return { error: "This record is not available." };
  const msg = String(message ?? "").trim().slice(0, 1000);
  if (msg.length < 5) return { error: "Tell us what looks wrong (a few words are enough)." };
  const recent = await db.engineReport.count({ where: { memberId: me.id, createdAt: { gte: new Date(Date.now() - 86_400_000) } } });
  if (recent >= 10) return { error: "You have sent several reports today. Please try again tomorrow." };
  await db.engineReport.create({ data: { memberId: me.id, recordId: r.id, message: msg } });
  await audit(me.id, "engine.reported", r.id);
  return { ok: true as const };
}

export async function saveSearch(name: string, query: string, notify: boolean) {
  const me = await requireMember();
  const n = String(name ?? "").trim().slice(0, 60);
  const q = new URLSearchParams(String(query ?? "").slice(0, 600));
  q.delete("page");
  if (!n) return { error: "Name this search." };
  if ((await db.engineSavedSearch.count({ where: { memberId: me.id } })) >= 20) return { error: "You can keep up to 20 saved searches. Remove one first." };
  await db.engineSavedSearch.create({ data: { memberId: me.id, name: n, query: q.toString(), notify: !!notify } });
  revalidatePath("/discover");
  return { ok: true as const };
}

export async function deleteSearch(id: number) {
  const me = await requireMember();
  await db.engineSavedSearch.deleteMany({ where: { id: Number(id) || 0, memberId: me.id } });
  revalidatePath("/discover");
  return { ok: true as const };
}
