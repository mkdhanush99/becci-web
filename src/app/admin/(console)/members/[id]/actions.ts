"use server";
import { revalidatePath } from "next/cache";
import { saveMemberData } from "@/lib/save-json";
import { db } from "@/lib/db";
import { audit, requireAdmin } from "@/lib/auth";
import { REVEAL_REASONS, SENSITIVE, sensitiveValue, type SensitiveField } from "@/lib/admin-data";
import { statusEmail } from "@/lib/email";
import { notify } from "@/lib/people";
import { STATUS } from "@/lib/org";
import { scopeError } from "@/lib/jurisdiction-server";

/** Figma U3 — reveal one masked field for 5 minutes. The value is only sent after the reason is written to the audit log. */
export async function revealField(memberId: string, field: string, reason: string): Promise<{ value?: string; error?: string }> {
  const a = await requireAdmin("members.reveal", "act", { scoped: true });
  if (await scopeError(a, memberId, `reveal:${field}`)) return { error: "Member not found." };
  if (!(field in SENSITIVE)) return { error: "Unknown field." };
  if (!(REVEAL_REASONS as readonly string[]).includes(reason)) return { error: "Choose a reason." };
  const m = await db.member.findUnique({ where: { id: memberId }, select: { id: true, role: true } });
  if (!m || m.role !== "member") return { error: "Member not found." };
  await audit(a.id, `reveal:${field}`, memberId, `${reason} · 5 min`);
  return { value: await sensitiveValue(memberId, field as SensitiveField) };
}

export type NoteState = { error?: string; done?: boolean } | null;

export async function addNote(_: NoteState, fd: FormData): Promise<NoteState> {
  const a = await requireAdmin("members.view", "act", { scoped: true });
  const memberId = String(fd.get("memberId") || ""), kind = fd.get("kind") === "duplicate" ? "duplicate" : "note";
  const body = String(fd.get("body") || "").trim().slice(0, 1000);
  if (await scopeError(a, memberId, "note")) return { error: "Member not found." };
  if (body.length < 3) return { error: kind === "duplicate" ? "Say which registration this may duplicate, and why." : "Write the note." };
  if (!(await db.member.findUnique({ where: { id: memberId }, select: { id: true } }))) return { error: "Member not found." };
  await db.adminNote.create({ data: { memberId, authorId: a.id, kind, body } });
  await audit(a.id, kind === "duplicate" ? "member:flag_duplicate" : "member:note", memberId, body);
  revalidatePath(`/admin/members/${memberId}`);
  return { done: true };
}

export async function resolveDuplicate(noteId: number, memberId: string) {
  const a = await requireAdmin("members.suspend", "act", { scoped: true });
  if (await scopeError(a, memberId, "duplicate flag")) return;
  await db.adminNote.updateMany({ where: { id: noteId, memberId, kind: "duplicate" }, data: { open: false } });
  await audit(a.id, "member:duplicate_resolved", memberId, `flag #${noteId}`);
  revalidatePath(`/admin/members/${memberId}`);
}

/** Suspend (status HOLD) or restore. The previous status is kept so restoring returns the member to where they were. */
export async function setSuspension(_: NoteState, fd: FormData): Promise<NoteState> {
  const a = await requireAdmin("members.suspend", "act", { scoped: true });
  const memberId = String(fd.get("memberId") || ""), restore = fd.get("restore") === "1";
  const reason = String(fd.get("body") || "").trim().slice(0, 1000);
  if (reason.length < 5) return { error: restore ? "Record why the suspension is lifted." : "Write the reason. The member is told the concern and given time to respond." };
  if (await scopeError(a, memberId, "suspension")) return { error: "Member not found." };
  const m = await db.member.findUnique({ where: { id: memberId } });
  if (!m || m.role !== "member") return { error: "Member not found." };
  const data = JSON.parse(m.data || "{}");
  let next: string;
  if (restore) {
    if (m.status !== "HOLD") return { error: "This account is not suspended." };
    next = typeof data._suspendedFrom === "string" && data._suspendedFrom in STATUS ? data._suspendedFrom : "ACTIVE";
    delete data._suspendedFrom;
  } else {
    if (m.status === "HOLD") return { error: "This account is already suspended." };
    data._suspendedFrom = m.status;
    next = "HOLD";
  }
  await saveMemberData(memberId, m.data, data, { status: next, statusNote: reason });
  await statusEmail(m, next, reason, m.status);
  await notify(memberId, `Account ${restore ? "restored" : "suspended"}`, reason, "/dashboard");
  await audit(a.id, restore ? "member:restore" : "member:suspend", memberId, reason);
  revalidatePath(`/admin/members/${memberId}`);
  return { done: true };
}
