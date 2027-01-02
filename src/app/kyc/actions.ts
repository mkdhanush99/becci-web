"use server";
// KYC (Aadhaar via DigiLocker) and KYB (Udyam via IDSPay) started from My Profile or Verification.
import { redirect } from "next/navigation";
import { saveMemberData } from "@/lib/save-json";
import { revalidatePath } from "next/cache";
import { audit, requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { kycBack, setKycBack, startDigilocker } from "@/lib/digilocker";
import { udyamVerificationService } from "@/lib/verification-services/udyamVerificationService";

export async function startMemberKyc(fd: FormData) {
  const m = await requireMember();
  const back = kycBack(String(fd.get("back") ?? ""));
  if (!fd.get("dlConsent")) redirect(`${back}?dl=consent#kyc`);
  const r = await startDigilocker("/kyc/digilocker", { flow: "member", key: m.id });
  if (!("url" in r)) redirect(`${back}?dl=${r.error}#kyc`);
  await setKycBack(back);
  await audit(m.id, "kyc:start", m.id);
  redirect(r.url);
}

export type KybState = { status: "idle" | "verified" | "error"; message: string; name?: string; number?: string; fields?: [string, string][] };

/** Udyam lookup with the issuing register (IDSPay). A record found marks the member's KYB as done. */
export async function verifyKybUdyam(_: KybState, fd: FormData): Promise<KybState> {
  const m = await requireMember();
  const raw = String(fd.get("udyam") ?? "").trim();
  if (!raw) return { status: "error", message: "Enter your Udyam Registration Number, for example UDYAM-TS-02-0012345." };
  const r = await udyamVerificationService.verify(raw, { id: m.id, role: "member" });
  if (!r.verified) return { status: "error", message: r.message || "The Udyam number could not be verified. Check it and try again." };
  const fresh = await db.member.findUnique({ where: { id: m.id }, select: { data: true } });
  const data = JSON.parse(fresh?.data || "{}");
  data.kyb = { verified: true, via: "udyam", number: r.number, name: r.name, at: new Date().toISOString(), ref: r.ref || undefined };
  await saveMemberData(m.id, fresh?.data, data);
  await audit(m.id, "kyb:verified", m.id);
  revalidatePath("/profile");
  revalidatePath("/verification");
  return { status: "verified", message: "Business verified with the Udyam register.", name: r.name, number: r.number, fields: r.fields.slice(0, 6) };
}
