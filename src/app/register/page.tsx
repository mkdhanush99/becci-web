// Figma 05 · A1 Registration landing — Desktop 1440 (8:2) / Mobile 390 (9:480)
import { siteOrigin } from "@/lib/agent";
import type { Metadata } from "next";
import { ButtonLink, Icon, Logo } from "@/design/ui";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { IconName } from "@/design/icon-data";
import { OrgJsonLd, PortalFooter } from "@/components/AgentSignals";

export async function generateMetadata(): Promise<Metadata> {
  return {
  title: "Create your Digital Passport",
  description: "Register for BECCI membership and create your Digital Business Passport: one identity for your work, enterprise and network.",
  alternates: { canonical: `${await siteOrigin()}/register` },
};
}

const STEPS: [IconName, string, string][] = [
  ["user", "Your basic details", "Name, date of birth, contact, where you live."],
  ["smartphone", "Confirm your mobile", "We send a 6-digit code. This confirms the number is yours — nothing more."],
  ["briefcase", "Tell us what you do", "Student, homemaker, professional, salaried, business owner, artisan — or several."],
  ["id-card", "Your Passport", "A shareable profile, QR code and PDF — showing only what you choose."],
];

export default async function RegisterLanding({ searchParams }: { searchParams: Promise<{ invite?: string }> }) {
  // Older shared links (/register?invite=…) open the invitation page.
  const invite = (await searchParams).invite;
  if (invite && /^[A-Za-z0-9_-]{8,40}$/.test(invite)) redirect(`/invite/${invite}`);
  return (
    <div className="bdp flex min-h-screen flex-col md:flex-row">
      {/* Brand panel (desktop 600px) — full-screen on mobile */}
      <section className="flex min-h-screen flex-col gap-10 bg-bg-inverse px-6 pb-10 pt-16 md:min-h-0 md:w-[42%] md:max-w-[600px] md:px-12 md:py-12 lg:px-20">
        <Logo tone="white" className="h-[27px] w-[110px]" />
        <span className="flex-1" />
        <p className="t-overline text-text-on-inverse-muted">BECCI Digital Passport</p>
        <h1 className="t-display-m lg:t-display-l max-w-[440px] text-text-on-inverse">One identity for your work, your enterprise and your network.</h1>
        <span className="h-0.5 w-12 bg-signature-gold" aria-hidden />
        <p className="t-body-m lg:t-body-l hidden max-w-[440px] text-text-on-inverse-muted md:block">Build your profile at your own pace. You decide what is public, what only BECCI members can see, and what stays private.</p>
        <p className="t-body-m text-text-on-inverse-muted md:hidden">About 4 minutes. Save and finish later at any step. You decide what others can see.</p>
        <div className="flex flex-col gap-6 md:hidden">
          <ButtonLink href="/register/details" variant="secondary" icon="arrow-right" className="w-full border-transparent">Start registration</ButtonLink>
          <Link href="/sign-in" className="t-label-m text-text-on-inverse">Already registered? Sign in</Link>
        </div>
        <span className="hidden flex-1 md:block" />
        <p className="t-quote hidden text-text-on-inverse-muted md:block">Building Businesses • Building Bharat</p>
        <div className="-mx-6 md:-mx-12 lg:-mx-20"><PortalFooter tone="dark" /></div>
        <OrgJsonLd path="/register" title="Create your Digital Passport" desc="Register for BECCI membership and create a Digital Business Passport." />
      </section>

      {/* Start (desktop only) */}
      <main className="hidden flex-1 flex-col gap-8 px-12 pb-16 pt-24 md:flex lg:px-[120px]">
        <div className="flex max-w-[600px] flex-col gap-8">
          <h2 className="t-h1 text-text-primary">Create your Digital Passport</h2>
          <p className="t-body-l text-text-secondary">Takes about 4 minutes. You can save and finish later.</p>
          <ol className="flex flex-col gap-5 rounded-ds-lg border border-border-default bg-bg-surface p-8">
            {STEPS.map(([icon, t, d]) => (
              <li key={t} className="flex items-start gap-4">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-ds-md bg-bg-accent-soft text-text-accent"><Icon name={icon} size={20} /></span>
                <span className="flex flex-col gap-1"><span className="t-body-m-strong text-text-primary">{t}</span><span className="t-body-s text-text-secondary">{d}</span></span>
              </li>
            ))}
          </ol>
          <div className="t-body-s flex flex-col gap-3 rounded-ds-md border border-border-subtle bg-bg-subtle p-5">
            <p className="font-medium text-text-primary">Three separate things</p>
            <p className="text-text-secondary">Registered — when your mobile is confirmed.</p>
            <p className="text-text-secondary">BECCI member — when BECCI approves your membership — a separate step.</p>
            <p className="text-text-secondary">Verified — only for specific items you choose to verify later (not available yet).</p>
          </div>
          <div className="flex items-center gap-4">
            <ButtonLink href="/register/details" icon="arrow-right">Start registration</ButtonLink>
            <ButtonLink href="/sign-in" variant="ghost">I already have an account</ButtonLink>
          </div>
        </div>
      </main>
    </div>
  );
}
