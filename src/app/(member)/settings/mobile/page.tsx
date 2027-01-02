import type { Metadata } from "next";
import { cookies } from "next/headers";
import { requireMember } from "@/lib/auth";
import { maskMobile, testOtpEnabled } from "@/lib/bdp";
import { MemberPage } from "@/design/ui";
import { isFresh } from "@/lib/fresh-code";
import { FreshCode, MobileCodeForm, MobileForm } from "../forms";

export const metadata: Metadata = { title: "Mobile number" };

export default async function Mobile({ searchParams }: { searchParams: Promise<{ step?: string; confirm?: string }> }) {
  const m = await requireMember();
  const pending = (await cookies()).get("becci_mobile_change")?.value;
  const sp = await searchParams, fresh = await isFresh(m.mobile);
  const code = fresh && sp.step === "code" && pending;
  return (
    <MemberPage crumb="Settings" back="/settings" title={code ? "Enter the 6-digit code" : "Change mobile number"}
      lead={code ? `Sent to ${maskMobile(pending)}.` : `Current: ${maskMobile(m.mobile)}. You sign in with this number.`}>
      {code ? <MobileCodeForm testMode={testOtpEnabled()} /> : fresh ? <MobileForm /> : <FreshCode what="mobile" masked={maskMobile(m.mobile)} sent={sp.confirm === "1"} testMode={testOtpEnabled()} />}
    </MemberPage>
  );
}
