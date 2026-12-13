"use server";
import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/auth";
import { headOf, logReminder, recordCharge, voidCharge } from "@/lib/chapter-head";
import { CHANNELS, RESPONSES } from "@/lib/outreach";

export type HState = { error?: string; done?: string } | null;
const s = (fd: FormData, k: string, max = 300) => String(fd.get(k) ?? "").trim().slice(0, max);

async function ctx(fd: FormData) {
  const me = await requireMember();
  const c = await headOf(me.id, s(fd, "slug", 80));
  return c ? { me, c } : null;
}

export async function reminderAction(_: HState, fd: FormData): Promise<HState> {
  const x = await ctx(fd); if (!x) return { error: "Only Chapter Heads can do this." };
  const channel = s(fd, "channel", 20), response = s(fd, "response", 20);
  if (!(channel in CHANNELS) || !(response in RESPONSES)) return { error: "Choose how you reminded them and their response." };
  const r = await logReminder(x.me, x.c.id, s(fd, "memberId", 40), channel, response, s(fd, "note", 500));
  if ("error" in r) return { error: r.error };
  revalidatePath(`/chapters/${x.c.slug}/renewals`);
  return { done: "Reminder recorded." };
}

export async function chargeAction(_: HState, fd: FormData): Promise<HState> {
  const x = await ctx(fd); if (!x) return { error: "Only Chapter Heads can do this." };
  const r = await recordCharge(x.me, x.c.id, { memberId: s(fd, "memberId", 40), month: s(fd, "month", 7), amount: Number(s(fd, "amount", 10).replace(/[,\s₹]/g, "")), method: s(fd, "method", 10), reference: s(fd, "reference", 80), note: s(fd, "note", 300) });
  if ("error" in r) return { error: r.error };
  revalidatePath(`/chapters/${x.c.slug}/renewals`);
  return { done: `Recorded as ${r.receiptNo}. The member has been notified.` };
}

export async function voidChargeAction(_: HState, fd: FormData): Promise<HState> {
  const x = await ctx(fd); if (!x) return { error: "Only Chapter Heads can do this." };
  const r = await voidCharge(x.me, x.c.id, s(fd, "id", 40), s(fd, "reason", 200));
  if ("error" in r) return { error: r.error };
  revalidatePath(`/chapters/${x.c.slug}/renewals`);
  return { done: "Receipt voided." };
}
