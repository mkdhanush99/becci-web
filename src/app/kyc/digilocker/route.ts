// Return from DigiLocker for KYC started on My Profile or Verification ("member" flow). Fetch once, server-side;
// fill only empty registration fields (address, state and district as registered are kept) and record that KYC was
// completed, which shows the verified tick. Aadhaar number, photo and documents are never requested or stored.
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { audit, getMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { KYC_BACK_COOKIE, finishDigilocker, kycBack } from "@/lib/digilocker";
import { prefillValues, withKyc } from "@/lib/kyc";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const origin = process.env.NEXT_PUBLIC_SITE_URL || req.url; // behind the host proxy req.url can be internal
  const jar = await cookies();
  const back = new URL(kycBack(jar.get(KYC_BACK_COOKIE)?.value), origin);
  try { jar.delete(KYC_BACK_COOKIE); } catch { /* expires on its own */ }
  const m = await getMember();
  if (!m) return NextResponse.redirect(new URL("/sign-in", origin), 303);
  const r = await finishDigilocker("member");
  if ("error" in r) { back.searchParams.set("dl", r.error); back.hash = "kyc"; return NextResponse.redirect(back, 303); }
  const { data, dob } = withKyc(m.data, prefillValues(r.prefill), false);
  await db.member.update({ where: { id: m.id }, data: { data: JSON.stringify(data), ...(dob && !m.dob ? { dob } : {}) } });
  await audit(m.id, "kyc:verified", m.id);
  back.searchParams.set("kyc", "1");
  back.hash = "kyc";
  return NextResponse.redirect(back, 303);
}
