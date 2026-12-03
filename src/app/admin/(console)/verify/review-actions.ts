"use server";
// Verification decisions. Membership operations permission only (Super admin, Membership officer); audited in the library.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { decide } from "@/lib/verification";

export type DState = { error?: string; note?: string } | null;

export async function decideAction(id: string, _: DState, fd: FormData): Promise<DState> {
  const a = await requireAdmin("operations");
  const decision = String(fd.get("decision") ?? "");
  const note = String(fd.get("note") ?? "").replace(/\s+/g, " ").trim().slice(0, 500);
  if (!["approve", "reupload", "reject", "revoke"].includes(decision)) return { error: "Choose a decision.", note };
  if (decision === "approve" && !fd.get("compared")) return { error: "Confirm that you compared the document with the number and the business name.", note };
  try { await decide(a.id, id, decision as "approve", note); } catch (e) { return { error: (e as Error).message, note }; }
  revalidatePath("/admin/verify"); revalidatePath(`/admin/verify/${id}`); revalidatePath("/verification");
  redirect(`/admin/verify/${id}?done=${decision}`);
}

export type CState = { error?: string } | null;
/** Officer-triggered register lookup (IDSpay, billed, cached 30 days) of the number as submitted. Summary stored on the request. */
export async function registerCheckAction(id: string): Promise<CState> {
  const a = await requireAdmin("operations");
  const { db } = await import("@/lib/db");
  const { decryptField } = await import("@/lib/business-server");
  const { runVerification } = await import("@/lib/verify");
  const { REGISTER_CHECK, recordCheck } = await import("@/lib/verification");
  const { audit } = await import("@/lib/auth");
  const r = await db.verificationRequest.findUnique({ where: { id } });
  const kind = r ? REGISTER_CHECK[r.kind as keyof typeof REGISTER_CHECK] : undefined;
  if (!r || !kind) return { error: "No register lookup for this registration." };
  const res = await runVerification(kind, decryptField(r.numberCt), a.id);
  if (!res.result) return { error: res.error ?? "Lookup failed." };
  await recordCheck(id, { title: res.result.title, status: res.result.status, active: res.result.active, at: res.at!.toISOString(), by: a.id });
  await audit(a.id, `verification:register_check${res.cached ? ":cached" : ""}`, r.ref);
  revalidatePath(`/admin/verify/${id}`);
  return null;
}
