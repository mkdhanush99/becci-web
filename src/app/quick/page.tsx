// Temporary password access (no OTP). 404 unless QUICK_LOGIN is configured in the environment.
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getMember } from "@/lib/auth";
import { quickLoginEnabled } from "@/lib/quick-login";
import { JoinShell } from "@/components/JoinShell";
import QuickForm from "./QuickForm";

export const metadata: Metadata = { title: "Quick sign in", robots: { index: false, follow: false } };

export default async function QuickPage() {
  if (!quickLoginEnabled()) notFound();
  const m = await getMember();
  if (m) redirect(m.role === "admin" ? "/admin" : "/dashboard");
  return (
    <JoinShell tag="Temporary access" title="Quick" accent="sign in." headerLink={{ href: "/sign-in", label: "Normal sign in" }}
      lead="Username and password, no code. Temporary access for the BECCI team.">
      <span className="text-[12px] font-semibold uppercase tracking-[0.12em] text-text-secondary">Quick sign in</span>
      <h2 className="mt-3 text-[26px] font-medium leading-tight tracking-[-0.01em] text-action-primary md:text-[30px]">Enter your credentials</h2>
      <p className="mt-2 text-[15px] text-text-secondary">No OTP. You’ll be taken straight to your dashboard.</p>
      <QuickForm />
    </JoinShell>
  );
}
