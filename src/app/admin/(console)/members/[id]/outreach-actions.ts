"use server";
// Membership development (policy §3.2, §9.4): log each contact with a member and generate official payment links.
// Every link and contact is tied to the staff member, so conversions can be traced and reported.
import { revalidatePath } from "next/cache";
import { audit, requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { scopeError } from "@/lib/jurisdiction-server";
import { LINK_KINDS, createPayLink, type LinkKind } from "@/lib/membership-pay";
import { CHANNELS, DISCUSSED, RESPONSES } from "@/lib/outreach";

export type OState = { error?: string; done?: string; link?: { url: string; label: string; amount: number } } | null;
const s = (fd: FormData, k: string, max = 200) => String(fd.get(k) ?? "").trim().slice(0, max);

export async function logContactAction(_: OState, fd: FormData): Promise<OState> {
  const a = await requireAdmin("operations", "act", { scoped: true });
  const memberId = s(fd, "memberId", 40);
  if (await scopeError(a, memberId, "outreach")) return { error: "Member not found." };
  const channel = s(fd, "channel", 20), discussed = s(fd, "discussed", 20), response = s(fd, "response", 20), note = s(fd, "note", 500);
  if (!(channel in CHANNELS) || !(discussed in DISCUSSED) || !(response in RESPONSES)) return { error: "Choose how you contacted the member, what you discussed and their response." };
  await db.memberContact.create({ data: { memberId, staffId: a.id, channel, discussed, response, note } });
  await audit(a.id, "outreach:contact", memberId, `${CHANNELS[channel as keyof typeof CHANNELS]} · ${DISCUSSED[discussed as keyof typeof DISCUSSED]} · ${RESPONSES[response as keyof typeof RESPONSES]}`);
  revalidatePath(`/admin/members/${memberId}`);
  return { done: "Contact recorded." };
}

export async function payLinkAction(_: OState, fd: FormData): Promise<OState> {
  const a = await requireAdmin("operations", "act", { scoped: true });
  const memberId = s(fd, "memberId", 40), kind = s(fd, "kind", 20) as LinkKind;
  if (await scopeError(a, memberId, "pay link")) return { error: "Member not found." };
  if (!(kind in LINK_KINDS)) return { error: "Choose what the link is for." };
  const r = await createPayLink(a.id, memberId, kind);
  if ("error" in r) return { error: r.error };
  const discussed = kind === "upkeep" ? "upkeep" : kind === "bizconnect" ? "bizconnect" : kind;
  await db.memberContact.create({ data: { memberId, staffId: a.id, channel: s(fd, "channel", 20) in CHANNELS ? s(fd, "channel", 20) : "whatsapp", discussed, response: "link_sent", note: `Payment link ₹${r.amount}`, orderId: r.orderId } });
  revalidatePath(`/admin/members/${memberId}`);
  return { done: "Payment link ready. Send it to the member.", link: { url: r.url, label: r.label, amount: r.amount } };
}
