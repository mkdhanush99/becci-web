import "server-only";
// Chapter Head tools (membership policy §6.5, §6.7.6): Biz Connect renewal follow-up and monthly event-charge
// collection records. Chapter office-bearers only; every entry is audited and never deleted (voided with a reason).
import { db } from "./db";
import { audit } from "./auth";
import { nextNumber } from "./counter";
import { LEAD_ROLES } from "./chapters";
import { notify } from "./people";

export const HEAD_ROLES = [...LEAD_ROLES, "treasurer"];
export { CHARGE_METHODS } from "./chapter-head-shared";
import { CHARGE_METHODS } from "./chapter-head-shared";

/** The chapter, if this member heads it. */
export async function headOf(memberId: string, slug: string) {
  const c = await db.chapter.findUnique({ where: { slug }, select: { id: true, name: true, slug: true } });
  if (!c) return null;
  const me = await db.chapterMember.findUnique({ where: { chapterId_memberId: { chapterId: c.id, memberId } }, select: { status: true, role: true } });
  return me && me.status === "active" && HEAD_ROLES.includes(me.role as (typeof HEAD_ROLES)[number]) ? c : null;
}

export async function chapterBizMembers(chapterId: number) {
  const rows = await db.bizConnect.findMany({ where: { chapterId, status: { in: ["active", "expired", "approved"] } }, orderBy: { validUntil: "asc" } });
  const names = new Map((await db.member.findMany({ where: { id: { in: rows.map((r) => r.memberId) } }, select: { id: true, name: true } })).map((m) => [m.id, m.name]));
  const last = await db.memberContact.findMany({ where: { memberId: { in: rows.map((r) => r.memberId) }, discussed: { in: ["renewal", "bizconnect"] } }, orderBy: { createdAt: "desc" } });
  return rows.map((r) => ({ ...r, name: names.get(r.memberId) ?? "Member", lastReminder: last.find((l) => l.memberId === r.memberId) ?? null }));
}

export async function logReminder(head: { id: string }, chapterId: number, memberId: string, channel: string, response: string, note: string) {
  const b = await db.bizConnect.findFirst({ where: { chapterId, memberId } });
  if (!b) return { error: "This member is not in your chapter's Biz Connect list." };
  await db.memberContact.create({ data: { memberId, staffId: head.id, channel, discussed: "renewal", response, note: note.slice(0, 500) } });
  await audit(head.id, "chapter:renewal_reminder", memberId, `chapter ${chapterId} · ${channel} · ${response}`);
  return { ok: true as const };
}

export async function recordCharge(head: { id: string }, chapterId: number, x: { memberId: string; month: string; amount: number; method: string; reference: string; note: string }) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(x.month)) return { error: "Choose the month the charges cover." };
  if (!Number.isInteger(x.amount) || x.amount <= 0 || x.amount > 100000) return { error: "Enter the amount in whole rupees." };
  if (!(x.method in CHARGE_METHODS)) return { error: "Choose how it was paid." };
  if (["upi", "bank", "cheque"].includes(x.method) && x.reference.trim().length < 4) return { error: "Enter the UTR, transaction or cheque number." };
  const b = await db.bizConnect.findFirst({ where: { chapterId, memberId: x.memberId, status: { in: ["active", "expired"] } } });
  if (!b) return { error: "Choose a Biz Connect member of this chapter." };
  const year = new Date().getFullYear();
  const receiptNo = `BECCI-EVT-${year}-${String(await nextNumber(`event-charge-${year}`)).padStart(6, "0")}`;
  const row = await db.eventCharge.create({ data: { receiptNo, chapterId, memberId: x.memberId, month: x.month, amount: x.amount, method: x.method, reference: x.reference.trim().slice(0, 80), note: x.note.slice(0, 300), collectedBy: head.id } });
  await audit(head.id, "chapter:event_charge", x.memberId, `${receiptNo} · ₹${x.amount} · ${x.month} · chapter ${chapterId}`);
  await notify(x.memberId, `Event charges received · ${receiptNo}`, `₹${x.amount.toLocaleString("en-IN")} for ${x.month} chapter events, recorded by your Chapter Head.`, "/biz-connect");
  return { ok: true as const, receiptNo: row.receiptNo };
}

export async function voidCharge(head: { id: string }, chapterId: number, id: string, reason: string) {
  if (reason.trim().length < 5) return { error: "Give the reason." };
  const r = await db.eventCharge.updateMany({ where: { id, chapterId, voidedAt: null }, data: { voidedAt: new Date(), voidedBy: head.id, voidReason: reason.slice(0, 200) } });
  if (!r.count) return { error: "Receipt not found." };
  await audit(head.id, "chapter:event_charge_void", id, reason.slice(0, 200));
  return { ok: true as const };
}

/** Monthly statement: receipts for the month and totals by month (last 12 that have entries). */
export async function statement(chapterId: number, month: string) {
  const rows = await db.eventCharge.findMany({ where: { chapterId, month }, orderBy: { createdAt: "asc" } });
  const all = await db.eventCharge.groupBy({ by: ["month"], where: { chapterId, voidedAt: null }, _sum: { amount: true }, _count: true, orderBy: { month: "desc" }, take: 12 });
  const names = new Map((await db.member.findMany({ where: { id: { in: [...rows.map((r) => r.memberId), ...rows.map((r) => r.collectedBy)] } }, select: { id: true, name: true } })).map((m) => [m.id, m.name]));
  return { rows: rows.map((r) => ({ ...r, name: names.get(r.memberId) ?? "Member", by: names.get(r.collectedBy) ?? "" })), months: all.map((m) => ({ month: m.month, total: m._sum.amount ?? 0, count: m._count })) };
}
