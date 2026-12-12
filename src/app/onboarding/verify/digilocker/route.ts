// Return from DigiLocker (verify step). Fetch once, server-side, then save only the demographic fields the profile uses
// (date of birth, gender, parent's name, address) and the fact that KYC was completed. Aadhaar number, photo and
// documents are never requested or stored.
import { NextResponse } from "next/server";
import { audit, getMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { finishDigilocker } from "@/lib/digilocker";
import { prefillValues, withKyc } from "@/lib/kyc";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const base = new URL("/onboarding/verify", process.env.NEXT_PUBLIC_SITE_URL || req.url); // behind the host proxy req.url can be internal
  const m = await getMember();
  if (!m) return NextResponse.redirect(new URL("/sign-in", base), 303);
  const r = await finishDigilocker("onboard");
  if ("error" in r) { base.searchParams.set("dl", r.error); return NextResponse.redirect(base, 303); }
  const { data, dob } = withKyc(m.data, prefillValues(r.prefill), true);
  await db.member.update({ where: { id: m.id }, data: { data: JSON.stringify(data), ...(dob ? { dob } : {}) } });
  await audit(m.id, "kyc:verified", m.id);
  base.searchParams.set("kyc", "1");
  return NextResponse.redirect(base, 303);
}
