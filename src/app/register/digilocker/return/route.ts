// The one DigiLocker return address registered with IDSPay (https://member.becci.in/register/digilocker/return).
// IDSPay refuses generateToken (HTTP 422) for any other redirectUrl, so every flow returns here and is sent on to
// its own handler, chosen from the flow saved in the httpOnly DigiLocker cookie. Nothing is fetched or stored here.
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { DIGILOCKER_COOKIE, DIGILOCKER_RETURNS } from "@/lib/digilocker";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const origin = process.env.NEXT_PUBLIC_SITE_URL || req.url; // behind the host proxy req.url can be internal
  let flow = "";
  try { flow = JSON.parse((await cookies()).get(DIGILOCKER_COOKIE)?.value || "{}").f ?? ""; } catch { /* no cookie */ }
  const to = new URL(DIGILOCKER_RETURNS[flow] ?? "/onboarding/verify?dl=missing", origin);
  new URL(req.url).searchParams.forEach((v, k) => to.searchParams.set(k, v));
  return NextResponse.redirect(to, 303);
}
