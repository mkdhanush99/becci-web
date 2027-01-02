// Figma 05 · A3 OTP verification (8:391), errors (9:600), verifying/resend (24:1390)
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FlowColumn, FlowTopBar } from "@/design/flow";
import { maskMobile, testOtpEnabled } from "@/lib/bdp";
import { otpStatus } from "../register/actions";
import OtpForm from "./OtpForm";

export const metadata: Metadata = { title: "Confirm your mobile" };

export default async function VerifyOtp({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const s = await otpStatus();
  if (!s) redirect("/sign-in");
  const signin = (await searchParams).mode === "signin";
  return (
    <div className="bdp bdp-flow min-h-dvh">
      <FlowTopBar phase={signin ? 2 : 2} mobileTitle="Confirm mobile" backHref={signin ? "/sign-in" : "/register/details"} progress={signin ? undefined : 85} showSave={!signin} />
      <FlowColumn overline={signin ? "Sign in" : "Confirm mobile"} title="Enter the 6-digit code"
        lead={<>{signin ? <>If {maskMobile(s.mobile)} has a BECCI account, we sent a code by SMS, and to its email if that is confirmed in Settings.</> : <>Sent to {maskMobile(s.mobile)}.</>} <a href={signin ? "/sign-in" : "/register/details"} className="text-text-secondary underline-offset-2 hover:underline">Change number</a></>}>
        <OtpForm resendIn={s.resendIn} resendsLeft={s.resendsLeft} backHref={signin ? "/sign-in" : "/register/details"} testMode={testOtpEnabled()} emailOption={signin} />
      </FlowColumn>
    </div>
  );
}
