"use server";
// Member side of the Verification centre: send a proof document for one registration, or cancel a waiting request.
import { unlink } from "node:fs/promises";
import path from "node:path";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { saveUpload, UPLOAD_DIR } from "@/lib/upload";
import { submitRequest, withdrawRequest } from "@/lib/verification";

export type VReqState = { error?: string; done?: string } | null;

export async function requestVerification(businessId: string, kind: string, _: VReqState, fd: FormData): Promise<VReqState> {
  const me = await requireMember();
  if (!fd.get("consent")) return { error: "Tick the box so BECCI officers can view the document." };
  const recent = await db.verificationRequest.count({ where: { memberId: me.id, createdAt: { gt: new Date(Date.now() - 864e5) } } });
  if (recent >= 10) return { error: "You have sent 10 requests today. Try again tomorrow." };
  let file = "";
  try { file = await saveUpload(fd.get("file"), true, 5); } catch (e) { return { error: (e as Error).message }; }
  const doc = await db.document.create({ data: { memberId: me.id, kind: "verification_proof", label: "Verification proof", file, history: JSON.stringify([{ at: new Date(), status: "UPLOADED" }]) } });
  try {
    await submitRequest(me, businessId, kind, doc.id);
  } catch (e) {
    await db.document.delete({ where: { id: doc.id } });
    await unlink(path.join(UPLOAD_DIR, file)).catch(() => null);
    return { error: (e as Error).message };
  }
  revalidatePath("/verification");
  return { done: "Request sent. We will email you the outcome." };
}

export async function cancelVerification(id: string) {
  const me = await requireMember();
  await withdrawRequest(me.id, id).catch(() => null);
  revalidatePath("/verification");
}
