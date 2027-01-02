"use server";
import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/auth";
import { applyBiz, withdrawBiz } from "@/lib/bizconnect";

export type ApplyState = { error?: string; done?: boolean } | null;

export async function applyAction(_: ApplyState, fd: FormData): Promise<ApplyState> {
  const m = await requireMember();
  const r = await applyBiz(m, {
    businessId: String(fd.get("businessId") ?? "").slice(0, 40), businessCategory: String(fd.get("businessCategory") ?? ""),
    city: String(fd.get("city") ?? ""), note: String(fd.get("note") ?? ""), agree: fd.get("agree") === "on",
  });
  if ("error" in r) return { error: r.error };
  revalidatePath("/biz-connect/apply"); revalidatePath("/biz-connect");
  return { done: true };
}

export async function withdrawAction() {
  const m = await requireMember();
  await withdrawBiz(m.id);
  revalidatePath("/biz-connect/apply"); revalidatePath("/biz-connect");
}
