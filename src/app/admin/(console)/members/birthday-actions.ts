"use server";
// Admin → Members: send today's birthday greetings now (same job the daily cron runs; idempotent per member per year).
import { revalidatePath } from "next/cache";
import { audit, requireAdmin } from "@/lib/auth";
import { runBirthdayGreetings } from "@/lib/birthday";

export async function sendBirthdayGreetings() {
  const a = await requireAdmin("operations");
  const r = await runBirthdayGreetings();
  await audit(a.id, "birthday:greetings_sent", `notified ${r.notified} · emailed ${r.emailed} · already ${r.skipped}`);
  revalidatePath("/admin/members");
  return r;
}
