"use server";
import { revalidatePath } from "next/cache";
import { saveMemberData } from "@/lib/save-json";
import { db } from "@/lib/db";
import { audit, requireAdmin } from "@/lib/auth";
import { runVerification, type Verified, type VerifyKind } from "@/lib/verify";

export type { Verified, VerifyKind };
export type VerifyState = { error?: string; result?: Verified; cached?: boolean; at?: string } | null;

export async function checkVerification(kind: VerifyKind, _: VerifyState, fd: FormData): Promise<VerifyState> {
  const admin = await requireAdmin();
  const value = String(fd.get("value") || "").trim().toUpperCase();
  const memberId = String(fd.get("memberId") || "");
  const r = await runVerification(kind, value, admin.id, fd.get("fresh") === "1");
  if (!r.result) return { error: r.error };
  await audit(admin.id, `idspay:${kind}${r.cached ? ":cached" : ""}`, `${value}${memberId ? ` for ${memberId}` : ""}`);
  if (memberId) {
    const m = await db.member.findUnique({ where: { id: memberId } });
    if (m) {
      const d = JSON.parse(m.data);
      d.verifications = { ...(d.verifications ?? {}), [kind]: { value, title: r.result.title, status: r.result.status, at: r.at!.toISOString(), by: admin.id } };
      await saveMemberData(memberId, m.data, d);
      revalidatePath(`/admin/m/${memberId}`);
    }
  }
  return { result: r.result, cached: r.cached, at: r.at!.toISOString() };
}
