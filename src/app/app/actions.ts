"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { audit, currentSessionId, requireMember } from "@/lib/auth";
import { saveUpload } from "@/lib/upload";
import { statusEmail } from "@/lib/email";
import { notify } from "@/lib/people";

export async function chooseCategory(fd: FormData) {
  const m = await requireMember();
  if (m.status !== "APPROVED") return;
  const cat = await db.category.findUnique({ where: { id: Number(fd.get("categoryId")) } });
  if (!cat) return;
  // ponytail: payments flag is off, so approval + category = active. When Razorpay/Cashfree lands,
  // fee > 0 must create an order here and activate only from the verified webhook.
  if (cat.fee > 0 && process.env.FEATURE_PAYMENTS !== "true") throw new Error("Payments are not enabled yet");
  const last = await db.member.aggregate({ _max: { memberNo: true } });
  await db.member.update({ where: { id: m.id }, data: { categoryId: cat.id, status: "ACTIVE", memberNo: (last._max.memberNo ?? 1000) + 1 } });
  await statusEmail(m, "ACTIVE");
  await notify(m.id, "Welcome to BECCI!", `Your ${cat.name} is active.`, "/app");
  await audit(m.id, "activate", `category ${cat.name}`);
  revalidatePath("/app");
}

export async function uploadMoreDocs(fd: FormData) {
  const m = await requireMember();
  if (m.status !== "DOCS_REQUIRED") return;
  const f = await saveUpload(fd.get("doc"), true);
  const data = JSON.parse(m.data);
  data.extraDocs = [...(data.extraDocs || []), f];
  await db.member.update({ where: { id: m.id }, data: { data: JSON.stringify(data), status: "UNDER_VERIFICATION", statusNote: "" } });
  await audit(m.id, "docs_uploaded", m.id);
  revalidatePath("/app");
}

export async function revokeSession(fd: FormData) {
  const m = await requireMember();
  const id = String(fd.get("id"));
  const current = await currentSessionId();
  await db.session.updateMany({ where: { memberId: m.id, revokedAt: null, ...(id === "others" ? { id: { not: current! } } : { id }) }, data: { revokedAt: new Date() } });
  revalidatePath("/app/devices");
}
