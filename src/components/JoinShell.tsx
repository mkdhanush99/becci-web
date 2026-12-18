// Entry pages on member.becci.in (register landing, registration form, sign-in): public-site look — cream page,
// BECCI logo, large light headline on the left, white card on the right, pill actions. BECCI palette only.
import Link from "next/link";
import type { ReactNode } from "react";
import { Logo, cx } from "@/design/ui";

const pill = "ds-motion inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 text-[13px] font-semibold uppercase tracking-[0.08em] whitespace-nowrap disabled:pointer-events-none disabled:opacity-40";
export const pillPrimary = cx(pill, "bg-action-primary text-text-on-inverse hover:bg-action-primary-hover");
export const pillOutline = cx(pill, "border border-action-primary text-action-primary hover:bg-bg-muted");

export function JoinShell({ tag, title, accent, lead, aside, headerLink, wide, children }: {
  tag: string; title: ReactNode; accent: ReactNode; lead?: ReactNode; aside?: ReactNode; wide?: boolean;
  headerLink: { href: string; label: string }; children: ReactNode;
}) {
  return (
    <div className="bdp bdp-flow flex min-h-dvh flex-col bg-bg-page font-onest text-text-primary">
      <header className="border-b border-border-subtle">
        <div className="mx-auto flex h-16 w-full max-w-[1200px] items-center justify-between px-4 md:px-8">
          <Link href="/register" aria-label="BECCI membership"><Logo className="h-7 w-[114px]" /></Link>
          <Link href={headerLink.href} className="t-label-m text-action-primary hover:underline">{headerLink.label}</Link>
        </div>
      </header>
      <main className={cx("mx-auto grid w-full max-w-[1200px] flex-1 grid-cols-1 gap-6 px-4 py-8 md:px-8 md:py-14", wide ? "lg:gap-10 lg:py-14" : "lg:grid-cols-[1fr_520px] lg:gap-16 lg:py-20")}>
        <section className="flex min-w-0 flex-col gap-4 md:gap-5 lg:pt-4">
          <span className="inline-flex w-fit items-center gap-2 rounded-full border border-action-primary/30 bg-bg-surface py-1 pl-1 pr-3 text-[12px] font-medium text-action-primary">
            <span className="rounded-full bg-action-primary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-text-on-inverse">Membership</span>
            {tag}
          </span>
          <h1 className="max-w-[600px] text-[32px] font-normal leading-[1.08] tracking-[-0.02em] text-action-primary md:text-[52px] lg:text-[56px]">
            {title}<br /><span className="text-text-accent">{accent}</span>
          </h1>
          <span className="hidden h-0.5 w-12 bg-signature-gold md:block" aria-hidden />
          {lead && <p className={cx("hidden text-[17px] leading-relaxed text-text-secondary md:block", wide ? "max-w-[720px]" : "max-w-[480px]")}>{lead}</p>}
          {aside}
        </section>
        <section className="h-fit min-w-0 rounded-[20px] border border-border-default bg-bg-surface p-5 shadow-[0_1px_2px_rgba(16,54,92,0.04),0_12px_32px_-12px_rgba(16,54,92,0.12)] md:p-10">
          {children}
        </section>
      </main>
      <footer className="border-t border-border-subtle">
        <div className="mx-auto flex w-full max-w-[1200px] flex-wrap items-center justify-between gap-3 px-4 py-5 text-[13px] text-text-secondary md:px-8">
          <span>© BECCI</span>
          <span className="flex gap-5"><Link href="/terms" className="hover:underline">Terms</Link><Link href="/privacy" className="hover:underline">Privacy</Link><a href="https://becci.in" className="hover:underline">becci.in</a></span>
        </div>
      </footer>
    </div>
  );
}
