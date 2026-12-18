// Figma U0 · Admin sign-in with MFA — Desktop 1440 (23:2)
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { getAdmin, getPendingMobile, pendingAdmin } from "@/lib/auth";
import { Logo } from "@/design/ui";
import { otpauthUrl } from "@/lib/totp";
import { adminSignOut, ensureSecret } from "./actions";
import Link from "next/link";
import { db } from "@/lib/db";
import { EnrolPanel, MobileStep, NewPasswordStep, OtpStep, StaffIdStep, TotpStep } from "./forms";

export const metadata: Metadata = { title: "Admin sign-in", robots: { index: false } };
export const dynamic = "force-dynamic";

const LINK = "t-label-s inline-flex min-h-11 items-center text-text-accent underline underline-offset-2";

export default async function AdminSignIn({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  if (await getAdmin()) redirect("/admin");
  const { step } = await searchParams;
  const p = await pendingAdmin();
  let title = "Sign in to the admin console", body: React.ReactNode;
  let steps: string[] = [], at = 0, total = true;
  const me = p ? await db.member.findUnique({ where: { id: p.member.id }, select: { passwordTemp: true, mobile: true, loginId: true, mfaAt: true } }) : null;
  const staff = !!me?.mobile.startsWith("id:");
  if (p && me?.passwordTemp) {
    title = "Choose your password";
    steps = ["Staff ID", "New password", me.mfaAt ? "Authenticator code" : "Authenticator app"]; at = 1;
    body = <><p className="t-body-s mb-4 text-text-secondary">You signed in with a temporary password. Choose your own; only you will know it.</p><NewPasswordStep loginId={me.loginId ?? ""} /></>;
  } else if (p) {
    const { secret, enrolled } = await ensureSecret(p.member.id);
    steps = staff ? (enrolled ? ["Staff ID", "Authenticator code"] : ["Staff ID", "New password", "Authenticator app"]) : ["Mobile number", "SMS code", enrolled ? "Authenticator code" : "Authenticator app"];
    at = steps.length - 1;
    if (enrolled) {
      title = "Enter your authenticator code";
      body = <TotpStep hint={`Signed in as ${p.member.name}.`} />;
    } else {
      title = "Set up your authenticator app";
      const url = otpauthUrl(secret, p.member.name);
      const qr = await QRCode.toDataURL(url, { margin: 1, width: 288 });
      body = (
        <div className="flex flex-col gap-4">
          <p className="t-body-s text-text-secondary">Every admin confirms sign-in with a second check: a 6-digit code from an authenticator app on your phone (Google Authenticator, Microsoft Authenticator or similar). Link the app once, then enter the code it shows.</p>
          <EnrolPanel qr={qr} url={url} secret={secret} />
          <TotpStep />
        </div>
      );
    }
  } else if (step === "id") {
    steps = ["Staff ID"]; total = false;
    body = <><StaffIdStep /><Link href="/admin/sign-in" className={`${LINK} mt-2`}>Sign in with a mobile number instead</Link></>;
  } else if (step === "otp") {
    title = "Enter the code we sent";
    steps = ["Mobile number", "SMS code", "Authenticator"]; at = 1;
    const mobile = await getPendingMobile();
    body = <OtpStep masked={mobile ? `the number ending ${mobile.slice(-4)}` : ""} />;
  } else {
    steps = ["Mobile number", "SMS code", "Authenticator"];
    body = <><MobileStep /><Link href="/admin/sign-in?step=id" className={`${LINK} mt-2`} data-use-staff-id>No mobile number? Sign in with a staff ID</Link></>;
  }

  return (
    <main className="bdp flex min-h-dvh items-center justify-center !bg-bg-inverse px-4 py-10">
      <div className="w-full max-w-[440px] rounded-ds-lg bg-bg-surface p-6 sm:p-10">
        <Logo className="h-6 w-[90px]" />
        <h1 className="t-h2 mt-6 text-text-primary">{title}</h1>
        {steps.length > 0 && <p className="t-caption mb-6 mt-2 text-text-secondary" data-step>Step {at + 1}{total ? ` of ${steps.length}` : ""} · {steps[at]}</p>}
        {body}
        <p className="t-caption mt-6 text-text-secondary">Access is logged. Locked out, or lost your phone? Ask the Super admin at the BECCI Secretariat to reset your access.</p>
        {p && <form action={adminSignOut}><button className={LINK}>Use a different account</button></form>}
      </div>
    </main>
  );
}
