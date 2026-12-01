import type { Metadata } from "next";
import { cookies } from "next/headers";
import { requireMember } from "@/lib/auth";
import { maskMobile, testOtpEnabled } from "@/lib/bdp";
import { MemberPage } from "@/design/ui";
import { MobileCodeForm, MobileForm } from "../forms";

export const metadata: Metadata = { title: "Mobile number" };

export default async function Mobile({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  const m = await requireMember();
  const pending = (await cookies()).get("becci_mobile_change")?.value;
  const code = (await searchParams).step === "code" && pending;
  return (
    <MemberPage crumb="Settings" back="/settings" title={code ? "Enter the 6-digit code" : "Change mobile number"}
      lead={code ? `Sent to ${maskMobile(pending)}.` : `Current: ${maskMobile(m.mobile)}. You sign in with this number.`}>
      {code ? <MobileCodeForm testMode={testOtpEnabled()} /> : <MobileForm />}
    </MemberPage>
  );
}
