"use server";
// Community verification decisions. Membership operations permission only; every move is validated and audited in the library.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { decide, isCvStatus } from "@/lib/community-verification";
import { scopeError } from "@/lib/jurisdiction-server";

export type CvState = { error?: string; note?: string } | null;

export async function decideCommunity(id: string, _: CvState, fd: FormData): Promise<CvState> {
  const a = await requireAdmin("operations", "act", { scoped: true });
  const { db } = await import("@/lib/db");
  const r = await db.communityVerification.findUnique({ where: { id }, select: { memberId: true } });
  if (!r || (await scopeError(a, r.memberId, "community verification decision"))) return { error: "Request not found." };
  const to = String(fd.get("decision") ?? "");
  const note = String(fd.get("note") ?? "").replace(/\s+/g, " ").trim().slice(0, 1000);
  if (!isCvStatus(to)) return { error: "Choose a decision.", note };
  if (to === "verified" && !fd.get("compared")) return { error: "Confirm that you compared the certificate with the declared community and the member's name.", note };
  const err = await decide(a.id, id, to, note);
  if (err) return { error: err, note };
  revalidatePath("/admin/community-verify"); revalidatePath(`/admin/community-verify/${id}`); revalidatePath("/onboarding/verify");
  redirect(`/admin/community-verify/${id}?done=${to}`);
}
