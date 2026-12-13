// Sign in — public-site look (JoinShell), BECCI palette and logo.
import { siteOrigin } from "@/lib/agent";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getMember } from "@/lib/auth";
import { JoinShell } from "@/components/JoinShell";
import SignInForm from "./SignInForm";
import { OrgJsonLd } from "@/components/AgentSignals";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: "Sign in",
    description: "Sign in to the BECCI member portal with a one-time code sent to your registered mobile.",
    alternates: { canonical: `${await siteOrigin()}/sign-in` },
  };
}

export default async function SignIn({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const raw = (await searchParams).next;
  const next = typeof raw === "string" && /^(\/p\/[a-z0-9-]{3,60}|\/pay\/membership\/[A-Za-z0-9_-]{20,40})$/.test(raw) ? raw : null; // Passport and payment links only
  const m = await getMember();
  if (m) redirect(m.role === "admin" ? "/admin" : next ?? "/dashboard");
  return (
    <JoinShell tag="Member portal" title="Welcome" accent="to BECCI." headerLink={{ href: "/register/details", label: "Register" }}
      lead="Enter your registered mobile number. We’ll send a 6-digit code to sign you in.">
      <span className="text-[12px] font-semibold uppercase tracking-[0.12em] text-text-secondary">Sign in</span>
      <h2 className="mt-3 text-[26px] font-medium leading-tight tracking-[-0.01em] text-action-primary md:text-[30px]">Your mobile number</h2>
      <p className="mt-2 text-[15px] text-text-secondary">We will send a code to your registered mobile.</p>
      <SignInForm next={next} />
      <OrgJsonLd path="/sign-in" title="Sign in" desc="Sign in to the BECCI member portal." />
    </JoinShell>
  );
}
