// Figma U0 · Admin sign-in with MFA — Desktop 1440 (23:2)
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { getAdmin, pendingAdmin } from "@/lib/auth";
import { Logo } from "@/design/ui";
import { otpauthUrl } from "@/lib/totp";
import { adminSignOut, ensureSecret } from "./actions";
import Link from "next/link";
import { db } from "@/lib/db";
import { MobileStep, NewPasswordStep, OtpStep, StaffIdStep, TotpStep } from "./forms";

export const metadata: Metadata = { title: "Admin sign-in", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function AdminSignIn({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  if (await getAdmin()) redirect("/admin");
  const { step } = await searchParams;
  const p = await pendingAdmin();
  let title = "Sign in to administration", body: React.ReactNode;
  const temp = p ? (await db.member.findUnique({ where: { id: p.member.id }, select: { passwordTemp: true } }))?.passwordTemp : false;
  if (p && temp) {
    title = "Choose your password";
    body = <><p className="t-body-s mb-4 text-text-secondary">You signed in with a temporary password. Choose your own; only you will know it.</p><NewPasswordStep /></>;
  } else if (p) {
    const { secret, enrolled } = await ensureSecret(p.member.id);
    if (enrolled) {
      title = "Enter your authenticator code";
      body = <TotpStep hint={`Step 2 of 2 · signed in as ${p.member.name}`} />;
    } else {
      title = "Set up your authenticator";
      const qr = await QRCode.toDataURL(otpauthUrl(secret, p.member.name), { margin: 1, width: 176 });
      body = (
        <div className="flex flex-col gap-4">
          <p className="t-body-s text-text-secondary">MFA is required for every admin. Scan this code with an authenticator app (Google Authenticator, Microsoft Authenticator or similar), then enter the 6-digit code it shows.</p>
          <div className="flex items-center gap-4 rounded-ds-md border border-border-default bg-bg-subtle p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} alt="Authenticator setup QR code" width={120} height={120} className="rounded-ds-sm bg-white" />
            <div className="min-w-0"><p className="t-caption text-text-secondary">Or enter this key manually</p><p className="t-label-m break-all font-mono text-text-primary" data-testid="totp-secret">{secret.match(/.{1,4}/g)?.join(" ")}</p></div>
          </div>
          <TotpStep hint="Step 2 of 2 · first sign-in: confirm your authenticator" />
        </div>
      );
    }
  } else if (step === "id") {
    body = <><StaffIdStep /><Link href="/admin/sign-in" className="t-label-s mt-4 inline-block text-text-accent hover:underline">Sign in with a mobile number instead</Link></>;
  } else body = step === "otp" ? <OtpStep /> : <><MobileStep /><Link href="/admin/sign-in?step=id" className="t-label-s mt-4 inline-block text-text-accent hover:underline" data-use-staff-id>Sign in with a staff ID instead</Link></>;

  return (
    <main className="bdp flex min-h-dvh items-center justify-center !bg-bg-inverse px-4 py-10">
      <div className="w-full max-w-[440px] rounded-ds-lg bg-bg-surface p-6 sm:p-10">
        <Logo className="h-6 w-[90px]" />
        <p className="t-body-s mt-4 text-text-secondary">BECCI Digital Passport · Administration</p>
        <h1 className="t-h2 mb-6 mt-5 text-text-primary">{title}</h1>
        {body}
        <p className="t-caption mt-6 text-text-secondary">Access is logged. Accounts lock after 5 failed attempts. Lost your device? Contact the Super admin.</p>
        {p && <form action={adminSignOut} className="mt-2"><button className="t-label-s text-text-accent underline">Use a different account</button></form>}
      </div>
    </main>
  );
}
