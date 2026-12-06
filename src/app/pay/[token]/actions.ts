"use server";
// The customer tells the business they have paid. No sign-in: the private link is the key; reports are rate-limited.
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { reportPayment, type Errors } from "@/lib/invoices";

export type ReportState = { ok?: boolean; errors?: Errors; at?: number; values?: Record<string, string> };

export async function reportPaymentAction(token: string, _: ReportState, fd: FormData): Promise<ReportState> {
  const values = { amount: String(fd.get("amount") ?? ""), date: String(fd.get("date") ?? ""), method: String(fd.get("method") ?? "upi"), reference: String(fd.get("reference") ?? ""), name: String(fd.get("name") ?? "") };
  const ip = ((await headers()).get("x-forwarded-for") || "local").split(",")[0].trim();
  const r = await reportPayment(String(token), values, ip);
  if (!r.ok) return { errors: r.errors, at: Date.now(), values };
  revalidatePath(`/pay/${token}`);
  return { ok: true, at: Date.now() };
}
