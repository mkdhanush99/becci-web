"use client";
import { usePathname } from "next/navigation";

// Public header/footer are hidden inside the member portal and admin console (they have their own shell).
export default function PublicChrome({ children }: { children: React.ReactNode }) {
  const p = usePathname() ?? "";
  if (/^\/(app|admin|register|verify-otp|sign-in|account-recovery|onboarding|dashboard|profile|businesses|presence|networking|passport|settings|enquiries|notifications|verification|p|catalogue|ds|community|marketplace|opportunities|referrals|meetings|requirements|partnerships|innovation-hub|growth-tracker|biz-connect|visitors|connections|support|messages|chapters|invoices|pay|apply)(\/|$)/.test(p)) return null;
  return <div className="print:hidden">{children}</div>;
}
