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

/** Home: the membership card at true card proportions (ID-1), linking to Membership. The verified mark shows only for a backend-verified KYC. */
export function MemberCardPreview({ c }: { c: CardPreview }) {
  return (
    <Link href="/profile/card" aria-label={`Open your membership. ${c.statusLabel}. ${c.numberLabel} ${c.number}`} data-card-preview
      className="app-press group relative block aspect-[1.586] w-full overflow-hidden rounded-[20px] bg-[linear-gradient(135deg,#10365C_0%,#0A2352_48%,#081A30_100%)] text-text-on-inverse shadow-[0_24px_48px_-20px_rgba(8,26,48,0.55),0_2px_6px_-2px_rgba(8,26,48,0.3)] [container-type:inline-size]">
      <span aria-hidden className="absolute inset-0 rounded-[20px] ring-1 ring-inset ring-signature-gold/35" />
      <span aria-hidden className="absolute -right-[18cqw] -top-[30cqw] size-[78cqw] rounded-full border border-signature-gold/20" />
      <span aria-hidden className="absolute -right-[4cqw] -top-[16cqw] size-[50cqw] rounded-full border border-signature-gold/12" />
      <span aria-hidden className="app-card-sheen absolute inset-0" />
      <span className="absolute inset-0 flex flex-col justify-between p-[6cqw]">
        <span className="flex items-start justify-between gap-3">
          <Logo tone="white" className="h-[5.4cqw] w-auto" />
          <span className={cx("text-[max(10px,2.7cqw)] font-semibold uppercase tracking-[0.24em]", c.active ? "text-signature-gold" : "text-text-on-inverse-muted")}>{c.active ? "Member" : "Applicant"}</span>
        </span>
        <span className="flex items-center gap-[3.5cqw]">
          <Avatar name={c.name} src={c.photo} className="!size-[13cqw] shrink-0 !text-[4cqw] ring-2 ring-signature-gold/80" />
          <span className="flex min-w-0 flex-col gap-[0.6cqw]">
            <span className="flex items-center gap-1.5 truncate font-[family-name:var(--font-serif4)] text-[max(18px,6.2cqw)] font-semibold leading-[1.1]">{c.name}{c.kyc && <span className="inline-flex shrink-0 text-signature-gold" data-card-verified><Icon name="check-circle" size={16} label="KYC verified" /></span>}</span>
            <span className="truncate text-[max(12px,3.3cqw)] text-text-on-inverse-muted">{[c.plan, c.validUntil === "Lifetime" ? "Lifetime" : c.validUntil ? `Valid until ${c.validUntil}` : null].filter(Boolean).join(" · ") || c.statusLabel}</span>
          </span>
        </span>
        <span className="flex items-end justify-between gap-3">
          <span className="flex min-w-0 flex-col"><span className="text-[max(9px,2.3cqw)] uppercase tracking-[0.16em] text-text-on-inverse-muted">{c.numberLabel}</span><span className="whitespace-nowrap text-[max(14px,4.4cqw)] font-medium tabular-nums tracking-[0.05em]">{c.number}</span></span>
          <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[max(11px,3cqw)]"><span aria-hidden className={cx("size-[1.8cqw] min-h-1.5 min-w-1.5 rounded-full", c.active ? "bg-signature-gold" : "bg-text-on-inverse-muted")} />{c.active ? "Active" : c.statusLabel}</span>
        </span>
      </span>
    </Link>
  );
}

/** Native large title: small context line, a big title, an optional line and trailing control. No banner box. */
export function LargeTitle({ eyebrow, title, line, trailing, serif = false, ...rest }: { eyebrow?: ReactNode; title: ReactNode; line?: ReactNode; trailing?: ReactNode; serif?: boolean } & Record<`data-${string}`, string | boolean | undefined>) {
  return (
    <header className="flex items-end justify-between gap-4 pt-1" {...rest}>
      <div className="flex min-w-0 flex-col gap-1">
        {eyebrow && <p className="app-enter t-label-m text-text-secondary">{eyebrow}</p>}
        <h1 className={cx("app-enter text-[28px] font-semibold leading-[34px] tracking-[-0.02em] text-text-primary sm:text-[36px] sm:leading-[42px]", serif && "font-[family-name:var(--font-serif4)] tracking-[-0.01em]")} style={{ ["--i" as string]: 1 }}>{title}</h1>
        {line && <p className="app-enter t-body-m text-text-secondary" style={{ ["--i" as string]: 2 }}>{line}</p>}
      </div>
      {trailing}
    </header>
  );
}

/** Horizontal, snapping row that bleeds to the screen edge on phones (cards peek to show there is more). */
export function Rail({ label, children, ...rest }: { label: string; children: ReactNode } & Record<`data-${string}`, string | boolean | undefined>) {
  return (
    <ul role="list" aria-label={label} className="app-scroll -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 pb-2 sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:mx-0 lg:px-0" {...rest}>{children}</ul>
  );
}

export type Opp = { id: string; kind: string; title: string; authority: string; source: string; state: string; deadline: string; reason?: string };
const KIND: Record<string, { label: string; icon: IconName; tone: string }> = {
  tender: { label: "Tender", icon: "file-text", tone: "bg-bg-accent-soft text-action-primary" },
  scheme: { label: "Scheme", icon: "award", tone: "bg-status-success-bg text-status-success" },
  opportunity: { label: "Opportunity", icon: "briefcase", tone: "bg-status-warning-bg text-status-warning" },
};
/** Days from today (IST, yyyy-mm-dd) to a deadline; null when there is none. */
export const daysTo = (deadline: string, today: string) => deadline ? Math.round((Date.parse(`${deadline}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 864e5) : null;
const dueLabel = (d: number | null) => d === null ? "No deadline listed" : d < 0 ? "Closed" : d === 0 ? "Closes today" : d === 1 ? "Closes tomorrow" : `${d} days left`;

/** Opportunity card: kind, deadline, what it is, who published it and where it came from. Nothing inferred. */
export function OppCard({ o, today, from, i = 0 }: { o: Opp; today: string; from: string; i?: number }) {
  const k = KIND[o.kind] ?? KIND.opportunity;
  const d = daysTo(o.deadline, today);
  const urgent = d !== null && d >= 0 && d <= 7;
  const due = d !== null && d > 30 ? `Closes ${new Date(`${o.deadline}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })}` : dueLabel(d);
  return (
    <li className="w-[min(78vw,300px)] shrink-0 snap-start">
      <Link href={`/discover/${o.id}?from=${from}`} data-opp={o.kind} className="app-press app-lift flex h-full min-h-[200px] flex-col gap-3 rounded-[16px] border border-border-subtle bg-bg-surface p-4" data-i={i}>
        <span className="flex items-center justify-between gap-2">
          <span className={cx("t-label-s inline-flex items-center gap-1.5 rounded-full px-2.5 py-1", k.tone)}><Icon name={k.icon} size={14} />{k.label}</span>
          <span className={cx("t-label-s inline-flex items-center gap-1", urgent ? "text-status-error" : "text-text-secondary")}><Icon name="clock" size={14} />{due}</span>
        </span>
        <span className="t-body-m-strong line-clamp-3 text-text-primary">{o.title}</span>
        <span className="t-body-s line-clamp-1 text-text-secondary">{o.authority || "Publisher not listed"}</span>
        {o.reason && <span className="t-body-s line-clamp-2 rounded-ds-md bg-bg-subtle px-2.5 py-1.5 text-text-secondary"><span className="font-medium text-text-accent">Why you: </span>{o.reason}</span>}
        <span className="t-caption mt-auto flex items-center gap-1.5 border-t border-border-subtle pt-2.5 text-text-tertiary"><Icon name="globe" size={13} /><span className="truncate">{o.source}{o.state ? ` · ${o.state}` : ""}</span></span>
      </Link>
    </li>
  );
}

/** Section header for app screens: title, optional count and a trailing "See all". */
export function Head({ id, title, line, href, more = "See all" }: { id: string; title: ReactNode; line?: ReactNode; href?: string; more?: string }) {
  return (
    <div className="flex items-end justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-0.5"><h2 id={id} className="text-[20px] font-semibold leading-[26px] tracking-[-0.01em] text-text-primary">{title}</h2>{line && <p className="t-body-s text-text-secondary">{line}</p>}</div>
      {href && <Link href={href} className="t-label-m inline-flex min-h-12 shrink-0 items-center gap-0.5 text-text-accent">{more}<Icon name="chevron-right" size={16} /></Link>}
    </div>
  );
}
