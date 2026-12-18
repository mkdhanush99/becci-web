// A member's invite link. Public, not indexed. Shows who invited the visitor (name only) and a free sign-up form.
import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { getMember } from "@/lib/auth";
import { INDIAN_STATES } from "@/lib/regform";
import { recordOpen, referrerOf } from "@/lib/member-referral";
import { ButtonLink, Icon } from "@/design/ui";
import { PublicShell } from "@/design/passport/PassportDocument";
import { JoinForm } from "./JoinForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Join BECCI free", robots: { index: false, follow: false } };

const GETS = [
  { icon: "users", t: "Member directory", d: "Find BECCI business owners by name, business and city." },
  { icon: "package", t: "Marketplace", d: "Browse products and services from members, and send enquiries." },
  { icon: "id-card", t: "Digital Passport", d: "Your own business profile page to share." },
] as const;

export default async function Invite({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const ref = await referrerOf(code.toLowerCase());
  const me = await getMember();
  if (ref && me?.id !== ref.id) {
    const h = await headers();
    await recordOpen(ref.id, (h.get("x-forwarded-for") || "local").split(",")[0].trim(), h.get("user-agent") || "");
  }
  const first = ref?.name.split(/\s+/)[0];
  return (
    <PublicShell signedIn={!!me} skipLabel="Skip to the form">
      <section className="bg-bg-inverse px-4 pb-14 pt-16 text-text-on-inverse md:pt-24" data-invite={ref ? "ok" : "unknown"}>
        <div className="mx-auto flex max-w-[640px] flex-col gap-4">
          <p className="t-overline text-text-on-inverse-muted">Free registration</p>
          <h1 className="t-display-m">{ref ? `${first} invited you to BECCI` : "Join BECCI free"}</h1>
          <span className="h-0.5 w-12 bg-signature-gold" aria-hidden />
          <p className="t-body-l text-text-on-inverse-muted">The Bahujan Entrepreneurs Chamber for Commerce &amp; Industry connects business owners. Join free with your name and mobile number. No documents needed.</p>
        </div>
      </section>
      <div className="mx-auto grid max-w-[960px] gap-10 px-4 py-10 md:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex flex-col gap-5">
          {me ? (
            <div className="flex flex-col gap-3 rounded-ds-lg border border-border-default bg-bg-surface p-5">
              <p className="t-body-m text-text-primary">You are already signed in to BECCI.</p>
              <ButtonLink href="/dashboard" className="w-fit">Go to your dashboard</ButtonLink>
            </div>
          ) : (
            <>
              <h2 className="t-h3 text-text-primary">Create your free account</h2>
              <JoinForm code={ref ? code.toLowerCase() : ""} states={INDIAN_STATES} />
              <p className="t-caption text-text-secondary">Already registered? <Link href="/sign-in" className="text-text-accent hover:underline">Sign in</Link>.</p>
            </>
          )}
        </div>
        <aside className="flex flex-col gap-4">
          <h2 className="t-label-m text-text-secondary">What you get free</h2>
          <ul className="flex flex-col gap-4">
            {GETS.map((g) => (
              <li key={g.t} className="flex gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-ds-md bg-bg-accent-soft text-text-accent"><Icon name={g.icon} size={18} /></span>
                <span className="flex flex-col"><span className="t-label-m text-text-primary">{g.t}</span><span className="t-body-s text-text-secondary">{g.d}</span></span>
              </li>
            ))}
          </ul>
          <p className="t-caption text-text-secondary">Invoices, quotations and chapter networking come with paid membership. You can upgrade any time.</p>
        </aside>
      </div>
    </PublicShell>
  );
}
