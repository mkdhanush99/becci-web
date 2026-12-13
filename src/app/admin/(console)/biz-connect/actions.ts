"use server";
// Biz Connect admission (policy §6.3–6.4). Membership operations only; every step audited by the library.
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { scopeError } from "@/lib/jurisdiction-server";
import { approveBiz, markContacted, rejectBiz } from "@/lib/bizconnect";

export type BState = { error?: string; done?: string } | null;
const s = (fd: FormData, k: string, max = 600) => String(fd.get(k) ?? "").trim().slice(0, max);

async function load(fd: FormData) {
  const a = await requireAdmin("operations", "act", { scoped: true });
  const id = s(fd, "id", 40);
  const b = await db.bizConnect.findUnique({ where: { id }, select: { id: true, memberId: true } });
  if (!b || (await scopeError(a, b.memberId, "biz connect"))) return null;
  return { a, b };
}
const done = (id: string) => { revalidatePath(`/admin/biz-connect/${id}`); revalidatePath("/admin/biz-connect"); };

export async function contactedAction(_: BState, fd: FormData): Promise<BState> {
  const x = await load(fd); if (!x) return { error: "Application not found." };
  const r = await markContacted(x.b.id, x.a.id);
  if ("error" in r) return { error: r.error };
  await db.memberContact.create({ data: { memberId: x.b.memberId, staffId: x.a.id, channel: s(fd, "channel", 20) || "call", discussed: "bizconnect", response: "interested", note: s(fd, "note", 500) } });
  done(x.b.id); return { done: "Marked as contacted." };
}

export async function approveAction(_: BState, fd: FormData): Promise<BState> {
  const x = await load(fd); if (!x) return { error: "Application not found." };
  const chapterId = Number(s(fd, "chapterId", 10));
  if (!Number.isInteger(chapterId) || chapterId <= 0) return { error: "Choose the chapter." };
  const r = await approveBiz(x.b.id, x.a.id, chapterId, s(fd, "category", 120), s(fd, "note"));
  if ("error" in r) return { error: r.error };
  done(x.b.id); return { done: "Approved. Send the official payment link from the member's Membership tab." };
}

export async function rejectAction(_: BState, fd: FormData): Promise<BState> {
  const x = await load(fd); if (!x) return { error: "Application not found." };
  const r = await rejectBiz(x.b.id, x.a.id, s(fd, "note"));
  if ("error" in r) return { error: r.error };
  done(x.b.id); return { done: "Declined. The member has been told why." };
}
