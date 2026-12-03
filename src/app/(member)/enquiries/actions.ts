"use server";
// Q2/Q3 member actions. Only the receiving member can act on an enquiry (checked in every query).
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { primaryBusiness } from "@/lib/business-server";
import { passportUrl } from "@/lib/passport";
import { replyToEnquiry, setEnquiryStatus } from "@/lib/enquiries";

export type ReplyState = { error?: string; done?: string; body?: string } | null;

export async function replyAction(id: string, _: ReplyState, fd: FormData): Promise<ReplyState> {
  const me = await requireMember();
  const body = String(fd.get("body") ?? "").trim().slice(0, 2000);
  if (body.length < 2) return { error: "Write your reply.", body };
  const biz = await primaryBusiness(me.id);
  const share = fd.get("via") === "phone";
  const phone = share && biz?.d.phone ? biz.d.phone : null;
  if (share && !phone) return { error: "Your business has no phone number. Add one in your business identity, or reply through BECCI.", body };
  const p = await db.passport.findUnique({ where: { memberId: me.id }, select: { slug: true } });
  try {
    await replyToEnquiry(id, me, body, phone, p ? passportUrl(p.slug) : passportUrl(""), [me.name, biz?.name].filter(Boolean).join(" · "));
  } catch (e) { return { error: (e as Error).message, body }; }
  revalidatePath("/enquiries");
  return { done: "Reply sent." };
}

export async function statusAction(id: string, status: "closed" | "spam" | "viewed") {
  const me = await requireMember();
  if (!["closed", "spam", "viewed"].includes(status)) return;
  await setEnquiryStatus(id, me.id, status);
  revalidatePath("/enquiries");
}
