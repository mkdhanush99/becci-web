// member.becci.in entry: register or sign in. Public-site look, BECCI palette and logo.
import { siteOrigin } from "@/lib/agent";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Icon } from "@/design/ui";
import { JoinShell, pillOutline, pillPrimary } from "@/components/JoinShell";
import { OrgJsonLd } from "@/components/AgentSignals";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: "BECCI membership — register or sign in",
    description: "Register for BECCI membership or sign in to the member portal.",
    alternates: { canonical: `${await siteOrigin()}/register` },
  };
}

export default async function RegisterLanding({ searchParams }: { searchParams: Promise<{ invite?: string }> }) {
  // Older shared links (/register?invite=…) open the invitation page.
  const invite = (await searchParams).invite;
  if (invite && /^[A-Za-z0-9_-]{8,40}$/.test(invite)) redirect(`/invite/${invite}`);
  return (
    <JoinShell tag="Member portal" title="Welcome to" accent="BECCI membership." headerLink={{ href: "/sign-in", label: "Sign in" }}
      lead="Register with your personal details, address, caste and profession. Members sign in with a code sent to their mobile.">
      <div className="flex flex-col gap-8" data-entry>
        <div className="flex flex-col gap-4">
          <span className="text-[12px] font-semibold uppercase tracking-[0.12em] text-text-secondary">New to BECCI</span>
          <h2 className="text-[26px] font-medium leading-tight tracking-[-0.01em] text-action-primary md:text-[30px]">Register as a member</h2>
          <p className="text-[15px] text-text-secondary">Five short screens, then a 6-digit code to confirm your mobile. You can apply for membership after registering.</p>
          <Link href="/register/details" className={pillPrimary}>Start registration<Icon name="arrow-right" size={16} /></Link>
        </div>
        <div className="flex items-center gap-3 text-[12px] uppercase tracking-[0.12em] text-text-tertiary" aria-hidden><span className="h-px flex-1 bg-border-default" />or<span className="h-px flex-1 bg-border-default" /></div>
        <div className="flex flex-col gap-4">
          <span className="text-[12px] font-semibold uppercase tracking-[0.12em] text-text-secondary">Already a member</span>
          <Link href="/sign-in" className={pillOutline}>Sign in<Icon name="arrow-right" size={16} /></Link>
        </div>
      </div>
      <OrgJsonLd path="/register" title="BECCI membership" desc="Register for BECCI membership or sign in to the member portal." />
    </JoinShell>
  );
}
