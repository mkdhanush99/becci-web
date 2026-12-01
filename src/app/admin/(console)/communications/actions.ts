"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { audit, requireAdmin } from "@/lib/auth";

export async function clearSuppression(email: string) {
  const a = await requireAdmin("admins");
  await db.emailSuppression.deleteMany({ where: { email } });
  await audit(a.id, "comms:suppression_cleared", email.replace(/^(.).*@/, "$1•••••@"));
  revalidatePath("/admin/communications");
}
