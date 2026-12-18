"use server";
import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/auth";
import { saveAd } from "@/lib/market-ad";

export type AdState = { error?: string; done?: string } | null;
export async function saveAdAction(_: AdState, fd: FormData): Promise<AdState> {
  const m = await requireMember();
  const r = await saveAd(m, { businessId: String(fd.get("businessId") ?? "").slice(0, 40), title: String(fd.get("title") ?? ""), description: String(fd.get("description") ?? "") });
  if ("error" in r) return { error: r.error };
  revalidatePath("/marketplace/promote");
  return { done: "Sent to BECCI for approval. It goes live once approved." };
}
