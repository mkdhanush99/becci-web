"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { activateMembership } from "@/lib/membership";
import { audit, requireMember } from "@/lib/auth";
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
  const u = await activateMembership(m.id, m.id, { categoryId: cat.id });
  await statusEmail(u, "ACTIVE");
  await notify(m.id, "Welcome to BECCI!", `Your ${cat.name} is active.`, "/app");
  await audit(m.id, "activate", `category ${cat.name}`);
  revalidatePath("/app");
}
