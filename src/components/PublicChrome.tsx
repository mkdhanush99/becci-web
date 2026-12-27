"use client";
import { usePathname } from "next/navigation";

// Public header/footer are hidden inside the member portal and admin console (they have their own shell).
// Every top-level folder of src/app/(member) must be listed here; scripts/check-public-chrome.mjs fails the check if one is missing.
export default function PublicChrome({ children }: { children: React.ReactNode }) {
  const p = usePathname() ?? "";
  if (/^\/(app|admin|register|verify-otp|sign-in|account-recovery|onboarding|dashboard|profile|businesses|presence|networking|passport|settings|enquiries|notifications|verification|p|catalogue|ds|community|marketplace|opportunities|referrals|meetings|requirements|partnerships|innovation-hub|growth-tracker|biz-connect|visitors|connections|support|messages|chapters|invoices|pay|apply|exchange|consortiums|impact|financial-services|upgrade|certificate|discover|activities|services|business|network|quotes|refer|r)(\/|$)/.test(p)) return null;
  return <div className="print:hidden">{children}</div>;
}
