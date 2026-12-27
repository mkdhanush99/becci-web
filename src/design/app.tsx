// Member app building blocks (server-safe): the navy hero band, round quick actions, service cards, section
// headers, the membership card preview and the tab hub used by Discover, Business and Network.
// Brand values only (src/design/tokens.ts); every link goes to an existing route.
import Link from "next/link";
import type { ReactNode } from "react";
import { Avatar, Icon, Logo, cx } from "./ui";
import type { IconName } from "./icon-data";
import type { Service, TabSection } from "@/lib/services";

/** Navy band at the top of a tab: overline, headline, one line, then anything below (search, card, actions). */
export function AppHero({ kicker, title, line, children, className, ...rest }: { kicker?: string; title: ReactNode; line?: ReactNode; children?: ReactNode; className?: string } & Record<`data-${string}`, string | boolean | undefined>) {
  return (
    <section className={cx("app-hero rounded-[24px] px-5 pb-6 pt-6 sm:px-8 sm:pb-8 sm:pt-8", className)} {...rest}>
      {kicker && <p className="app-enter t-overline text-signature-gold">{kicker}</p>}
      <h1 className="app-enter t-h1 mt-2 max-w-[640px] text-text-on-inverse max-sm:text-[26px] max-sm:leading-[32px]" style={{ ["--i" as string]: 1 }}>{title}</h1>
      {line && <p className="app-enter t-body-m mt-2 max-w-[560px] text-text-on-inverse-muted" style={{ ["--i" as string]: 2 }}>{line}</p>}
      {children && <div className="app-enter mt-5" style={{ ["--i" as string]: 3 }}>{children}</div>}
    </section>
  );
}

/** Round quick action with a visible label (no meaning hidden in an icon). */
export function ActionDial({ href, label, icon, badge = 0, gold = false, i = 0 }: { href: string; label: string; icon: IconName; badge?: number; gold?: boolean; i?: number }) {
  return (
    <Link href={href} className="app-enter app-press group flex min-h-[96px] flex-col items-center gap-2 rounded-ds-lg px-1 py-1 text-center focus-visible:outline-none" style={{ ["--i" as string]: i }} data-dial={label}>
      <span className={cx("relative flex size-14 items-center justify-center rounded-full transition-colors duration-150", gold ? "bg-signature-gold text-bg-inverse" : "bg-action-primary text-text-on-inverse group-hover:bg-action-primary-hover")} aria-hidden>
        <Icon name={icon} size={24} />
        {badge > 0 && <span className="t-caption absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-signature-gold px-1 font-semibold text-bg-inverse ring-2 ring-bg-page">{badge > 99 ? "99+" : badge}</span>}
      </span>
      <span className="t-label-m leading-tight text-text-primary">{label}{badge > 0 && <span className="sr-only">, {badge} new</span>}</span>
    </Link>
  );
}

export function AppSection({ id, title, line, action, children, className, ...rest }: { id: string; title: ReactNode; line?: ReactNode; action?: ReactNode; children: ReactNode; className?: string } & Record<`data-${string}`, string | boolean | undefined>) {
  return (
    <section aria-labelledby={id} className={cx("flex flex-col gap-3", className)} {...rest}>
      <div className="flex items-end justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 id={id} className="t-h3 text-text-primary">{title}</h2>
          {line && <p className="t-body-s text-text-secondary">{line}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export const SectionLink = ({ href, children }: { href: string; children: ReactNode }) => (
  <Link href={href} className="t-label-m inline-flex min-h-12 shrink-0 items-center gap-1 text-text-accent hover:underline">{children}<Icon name="arrow-right" size={14} /></Link>
);

/** Service card. "feature": the lead card of a section (navy, larger). "tile": icon, name and one line. */
export function ServiceCard({ s, variant = "tile", i = 0, meta }: { s: Service; variant?: "feature" | "tile" | "compact"; i?: number; meta?: ReactNode }) {
  if (variant === "feature") return (
    <Link href={s.href} data-service={s.key} className="app-enter app-press app-lift app-hero flex min-h-[148px] flex-col justify-between gap-4 rounded-[20px] p-5" style={{ ["--i" as string]: i }}>
      <span className="flex size-11 items-center justify-center rounded-ds-lg bg-signature-gold/15 text-signature-gold" aria-hidden><Icon name={s.icon} size={22} /></span>
      <span className="flex items-end justify-between gap-3">
        <span className="flex min-w-0 flex-col gap-1">
          <span className="t-h3 text-text-on-inverse">{s.label}</span>
          <span className="t-body-s text-text-on-inverse-muted">{s.line}</span>
          {meta}
        </span>
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-text-on-inverse/10 text-text-on-inverse" aria-hidden><Icon name="arrow-right" size={18} /></span>
      </span>
    </Link>
  );
  if (variant === "compact") return (
    <Link href={s.href} data-service={s.key} className="app-enter app-press app-lift flex h-full min-h-[112px] flex-col justify-between gap-3 rounded-[18px] border border-border-subtle bg-bg-surface p-4" style={{ ["--i" as string]: i }}>
      <span className="flex size-10 items-center justify-center rounded-ds-lg bg-bg-accent-soft text-action-primary" aria-hidden><Icon name={s.icon} size={20} /></span>
      <span className="flex flex-col gap-0.5"><span className="t-body-m-strong text-text-primary">{s.label}</span><span className="t-body-s line-clamp-2 text-text-secondary">{s.line}</span>{meta}</span>
    </Link>
  );
  return (
    <Link href={s.href} data-service={s.key} className="app-enter app-press app-lift flex min-h-[72px] items-center gap-3 rounded-[18px] border border-border-subtle bg-bg-surface px-4 py-3" style={{ ["--i" as string]: i }}>
      <span className="flex size-11 shrink-0 items-center justify-center rounded-ds-lg bg-bg-accent-soft text-action-primary" aria-hidden><Icon name={s.icon} size={22} /></span>
      <span className="flex min-w-0 flex-1 flex-col"><span className="t-body-m-strong text-text-primary">{s.label}</span><span className="t-body-s text-text-secondary">{s.line}</span>{meta}</span>
      <Icon name="chevron-right" size={18} className="shrink-0 text-text-tertiary" />
    </Link>
  );
}

/** A tab's sections: the first service of the first section leads as a feature card; later sections alternate grid and list. */
export function TabHub({ sections, counts = {} }: { sections: (TabSection & { services: Service[] })[]; counts?: Record<string, ReactNode> }) {
  return (
    <div className="flex flex-col gap-8" data-tab-hub>
      {sections.map((sec, n) => (
        <AppSection key={sec.id} id={`sec-${sec.id}`} title={sec.title} line={sec.line} data-hub-section={sec.id}>
          {n === 0 ? (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <div className="col-span-2"><ServiceCard s={sec.services[0]} variant="feature" meta={counts[sec.services[0].key]} /></div>
              {sec.services.slice(1).map((s, i, a) => <div key={s.key} className={cx(a.length % 2 === 1 && i === a.length - 1 && "max-md:col-span-2")}><ServiceCard s={s} variant="compact" i={i + 1} meta={counts[s.key]} /></div>)}
            </div>
          ) : n % 2 === 1 ? (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{sec.services.map((s, i, a) => <div key={s.key} className={cx(a.length % 2 === 1 && i === a.length - 1 && "max-md:col-span-2")}><ServiceCard s={s} variant="compact" i={i} meta={counts[s.key]} /></div>)}</div>
          ) : (
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">{sec.services.map((s, i) => <ServiceCard key={s.key} s={s} i={i} meta={counts[s.key]} />)}</div>
          )}
        </AppSection>
      ))}
    </div>
  );
}

/** A small count line for a service card ("3 new"), only for real, non-zero counts. */
export const CountNote = ({ n, word, inverse = false }: { n: number; word: string; inverse?: boolean }) => n > 0
  ? <span className={cx("t-label-s mt-1 inline-flex w-fit items-center gap-1.5 rounded-full px-2 py-0.5", inverse ? "bg-signature-gold text-bg-inverse" : "bg-status-warning-bg text-status-warning")}><span aria-hidden className={cx("size-1.5 rounded-full", inverse ? "bg-bg-inverse" : "bg-status-warning")} />{n} {word}</span>
  : null;

export type CardPreview = {
  name: string; photo: string | null; active: boolean; statusLabel: string;
  number: string; numberLabel: string; validUntil: string | null; plan: string | null; kyc: boolean;
};

/** Home: the membership card in miniature, linking to the full card. The verified mark shows only for a backend-verified KYC. */
export function MemberCardPreview({ c }: { c: CardPreview }) {
  return (
    <Link href="/profile/card" aria-label={`Open your membership card. ${c.statusLabel}. ${c.numberLabel} ${c.number}`} data-card-preview
      className="app-press app-lift relative block overflow-hidden rounded-[20px] border border-signature-gold/40 bg-gradient-to-br from-action-primary to-bg-inverse-raised p-5 text-text-on-inverse shadow-[0_20px_40px_-20px_rgba(0,0,0,0.6)]">
      <span aria-hidden className="absolute -right-10 -top-16 size-48 rounded-full border border-signature-gold/25" />
      <span className="relative flex items-start justify-between gap-3">
        <Logo tone="white" className="h-5 w-auto" />
        <span className={cx("t-overline", c.active ? "text-signature-gold" : "text-text-on-inverse-muted")}>{c.active ? "Member" : "Applicant"}</span>
      </span>
      <span className="relative mt-6 flex items-center gap-3">
        <Avatar name={c.name} src={c.photo} className="!size-12 ring-2 ring-signature-gold" />
        <span className="flex min-w-0 flex-col">
          <span className="t-h4 flex items-center gap-1.5 truncate text-text-on-inverse">{c.name}{c.kyc && <span className="inline-flex shrink-0 items-center text-signature-gold" data-card-verified><Icon name="check-circle" size={16} label="KYC verified" /></span>}</span>
          <span className="t-body-s truncate text-text-on-inverse-muted">{[c.plan, c.validUntil ? `Valid until ${c.validUntil}` : null].filter(Boolean).join(" · ") || c.statusLabel}</span>
        </span>
      </span>
      <span className="relative mt-5 flex flex-wrap items-end justify-between gap-x-3 gap-y-2 border-t border-text-on-inverse/10 pt-3">
        <span className="flex flex-col"><span className="t-label-s uppercase tracking-[0.14em] text-text-on-inverse-muted">{c.numberLabel}</span><span className="t-body-m-strong whitespace-nowrap tabular-nums tracking-[0.02em]">{c.number}</span></span>
        <span className="t-label-m flex shrink-0 items-center gap-1.5 whitespace-nowrap"><span aria-hidden className={cx("size-2 rounded-full", c.active ? "bg-signature-gold" : "bg-text-on-inverse-muted")} />{c.statusLabel}</span>
      </span>
    </Link>
  );
}
