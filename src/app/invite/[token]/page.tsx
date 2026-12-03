// Public visitor invitation. Shows who invited the visitor (name only, nothing else about them), the chapter meeting if
// any, and how to register. Never shows the visitor's own mobile or email.
import type { Metadata } from "next";
import Link from "next/link";
import { getMember } from "@/lib/auth";
import { openInvitation } from "@/lib/invitations";
import { istWhen } from "@/lib/events";
import { Icon } from "@/design/ui";
import { PublicShell } from "@/design/passport/PassportDocument";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Invitation · BECCI", robots: { index: false, follow: false } };

export default async function Invite({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const o = /^[A-Za-z0-9_-]{8,40}$/.test(token) ? await openInvitation(token) : null;
  const signedIn = !!(await getMember());
  if (!o) return (
    <PublicShell signedIn={signedIn}>
      <div className="mx-auto flex max-w-[560px] flex-col gap-4 px-4 py-20 text-center"><h1 className="t-h1">This invitation link is not valid</h1>
        <p className="t-body-m text-text-secondary">Check the link, or register directly.</p>
        <Link href="/register" className="t-label-m mx-auto inline-flex min-h-12 items-center rounded-ds-md bg-action-primary px-6 text-text-on-inverse">Register with BECCI</Link></div>
    </PublicShell>
  );
  const first = o.inv.name.split(/\s+/)[0];
  return (
    <PublicShell signedIn={signedIn}>
      <section className="bg-bg-inverse px-4 pb-16 pt-20 text-text-on-inverse md:pt-28">
        <div className="mx-auto flex max-w-[640px] flex-col gap-5">
          <p className="t-overline text-text-on-inverse-muted">Invitation</p>
          <h1 className="t-display-m">Namaste {first}, {o.inviter} invited you to BECCI</h1>
          <span className="h-0.5 w-12 bg-signature-gold" aria-hidden />
          <p className="t-body-l text-text-on-inverse-muted">The Bahujan Entrepreneurs Chamber for Commerce &amp; Industry brings business owners together: chapter meetings, referrals, a marketplace and a Digital Passport for your business.</p>
        </div>
      </section>
      <div className="mx-auto flex max-w-[640px] flex-col gap-6 px-4 py-10">
        {o.event && (
          <div className="flex gap-4 rounded-ds-lg border border-border-default bg-bg-surface p-5">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-ds-md bg-bg-accent-soft text-text-accent"><Icon name="calendar" /></span>
            <div><p className="t-label-m text-text-secondary">You are invited to a chapter meeting</p><p className="t-h3 text-text-primary">{o.event.title}</p><p className="t-body-m text-text-secondary">{istWhen(o.event.date)} · {o.event.location}</p>
              <p className="t-caption mt-1 text-text-secondary">Register to get your entry pass, or come along with {o.inviter.split(" ")[0]}.</p></div>
          </div>
        )}
        <ol className="t-body-m flex list-decimal flex-col gap-2 pl-5 text-text-primary">
          <li>Register: your details and a code to confirm your mobile. About 4 minutes.</li>
          <li>BECCI reviews your membership application separately.</li>
          <li>Build your Digital Passport and choose what others can see.</li>
        </ol>
        <a href={`/invite/${token}/start`} className="t-label-m inline-flex min-h-12 w-fit items-center gap-2 rounded-ds-md bg-action-primary px-6 text-text-on-inverse hover:bg-action-primary-hover">Start registration<Icon name="arrow-right" size={18} /></a>
        <p className="t-caption text-text-secondary">Already registered? <Link href="/sign-in" className="text-text-accent hover:underline">Sign in</Link>. Not interested? <Link href={`/invite/${token}/stop`} className="text-text-accent hover:underline">Stop invitations from BECCI</Link>.</p>
      </div>
    </PublicShell>
  );
}
