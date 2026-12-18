"use server";
import { requireMember } from "@/lib/auth";
import { payFromLink, startCheckout, startExtraCheckout, type StartResult } from "@/lib/membership-pay";

/** Starts a Cashfree checkout for one plan. Returns only the payment_session_id — never a key. */
export async function payForPlan(categoryId: number): Promise<StartResult> {
  const m = await requireMember();
  if (m.role !== "member") return { error: "Only members can buy a membership plan." };
  if (!Number.isInteger(categoryId)) return { error: "That plan is not available." };
  return startCheckout(m, categoryId);
}

/** Associate maintenance fee or the Biz Connect annual fee. */
export async function payExtra(purpose: "upkeep" | "bizconnect"): Promise<StartResult> {
  const m = await requireMember();
  if (m.role !== "member") return { error: "Only members can pay membership fees." };
  if (purpose !== "upkeep" && purpose !== "bizconnect") return { error: "That payment is not available." };
  return startExtraCheckout(m, purpose);
}

/** An official payment link sent by BECCI staff. */
export async function payLink(token: string): Promise<StartResult> {
  const m = await requireMember();
  if (m.role !== "member") return { error: "Only members can pay membership fees." };
  return payFromLink(m, String(token).slice(0, 60));
}
