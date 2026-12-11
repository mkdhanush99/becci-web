"use server";
import { requireMember } from "@/lib/auth";
import { startCheckout, type StartResult } from "@/lib/membership-pay";

/** Starts a Cashfree checkout for one plan. Returns only the payment_session_id — never a key. */
export async function payForPlan(categoryId: number): Promise<StartResult> {
  const m = await requireMember();
  if (m.role !== "member") return { error: "Only members can buy a membership plan." };
  if (!Number.isInteger(categoryId)) return { error: "That plan is not available." };
  return startCheckout(m, categoryId);
}
