"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { audit, can, requireMember } from "@/lib/auth";
import { notify } from "@/lib/people";
import { NEXT, REF_STATUS } from "@/lib/referrals";

const money = (v: FormDataEntryValue | null) => Math.max(0, Math.min(1e10, Math.round(Number(v) || 0)));

export async function giveReferral(fd: FormData) {
  const m = await requireMember();
  if (!can(m, "networking")) return;
  const toId = String(fd.get("toId"));
  const to = await db.member.findFirst({ where: { id: toId, status: "ACTIVE", category: { features: { contains: "networking" } } } });
  const prospect = String(fd.get("prospect") || "").trim().slice(0, 150), details = String(fd.get("details") || "").trim().slice(0, 2000);
  if (!to || to.id === m.id || !prospect || !details) return;
  const r = await db.referral.create({ data: { fromId: m.id, toId, prospect, details, prospectContact: String(fd.get("prospectContact") || "").slice(0, 200) } });
  await notify(toId, `New referral from ${m.name}`, `${prospect} — please acknowledge`, "/app/networking");
  await audit(m.id, "referral:give", `referral ${r.id} → ${toId}`);
  revalidatePath("/app/networking");
}

export async function updateReferral(id: number, fd: FormData) {
  const m = await requireMember();
  if (!can(m, "networking")) return;
  const r = await db.referral.findFirst({ where: { id, toId: m.id } }); // only the receiver updates
  if (!r) return;
  const want = String(fd.get("status"));
  const data: Record<string, unknown> = {};
  if (r.status === "SUBMITTED" && want === "ACKNOWLEDGED") data.ackAt = new Date();
  else if (!NEXT[r.status]?.includes(want)) return;
  data.status = want;
  if (want === "WON") Object.assign(data, { estValue: money(fd.get("estValue")), confirmedValue: money(fd.get("confirmedValue")), orders: Math.round(money(fd.get("orders"))) });
  if (want === "CLOSED") {
    data.closedAt = new Date();
    const rating = Math.round(Number(fd.get("rating")));
    if (rating >= 1 && rating <= 5 && !r.rating) Object.assign(data, { rating, feedback: String(fd.get("feedback") || "").slice(0, 500) }); // one rating per real referral
  }
  await db.referral.update({ where: { id }, data });
  await notify(r.fromId, `Referral update: ${REF_STATUS[want]}`, r.prospect, "/app/networking");
  await audit(m.id, `referral:${want}`, `referral ${id}`);
  revalidatePath("/app/networking");
}
