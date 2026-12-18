// BECCI Digital Passport component library — translated from Figma "04 — BECCI Design System".
// Each export notes its Figma component set. Server-safe (no hooks); interactive pieces live in ./interactive.tsx.
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { ICONS, type IconName } from "./icon-data";
import { KpiNumber } from "./KpiNumber";
import { DateInput } from "./DateInput";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/* Icon/* — Lucide-derived 24px outline, 1.75 stroke, recoloured via currentColor */
export function Icon({ name, size = 20, className, label }: { name: IconName; size?: number; className?: string; label?: string }) {
  return (
    <svg
      width={size} height={size} viewBox="0 0 24 24" fill="none" className={cx("shrink-0", className)}
      aria-hidden={label ? undefined : true} role={label ? "img" : undefined} aria-label={label}
      dangerouslySetInnerHTML={{ __html: ICONS[name] }}
    />
  );
}

/* Brand/Logo — official kit, never recoloured: navy on light, white on navy */
export function Logo({ tone = "navy", className = "h-6 w-[98px]", lazy }: { tone?: "navy" | "white"; className?: string; lazy?: boolean }) {
  // Intrinsic size (the official SVG's 4.07:1 ratio) reserves space before load; CSS sets the shown size.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={tone === "white" ? "/brand/becci-logo-white.svg" : "/brand/becci-logo-navy.svg"} alt="BECCI" width={98} height={24} loading={lazy ? "lazy" : undefined} className={className} />;
}

/* Button — Style=Primary|Secondary|Ghost|Danger; 48px min height; gold never used */
type BtnStyle = "primary" | "secondary" | "ghost" | "danger";
const BTN: Record<BtnStyle, string> = {
  primary: "bg-action-primary text-text-on-inverse hover:bg-action-primary-hover",
  secondary: "bg-bg-surface border border-border-default text-action-primary hover:border-action-primary",
  ghost: "text-text-accent hover:bg-bg-subtle",
  danger: "bg-status-error text-text-on-inverse hover:brightness-95",
};
export const btnClass = (v: BtnStyle = "primary", extra?: string) =>
  cx("btn-ds ds-motion t-label-m inline-flex min-h-11 items-center justify-center gap-2 rounded-ds-md px-5 py-2.5 whitespace-nowrap lg:min-h-10 lg:px-4 lg:py-2 disabled:pointer-events-none disabled:opacity-40 aria-disabled:pointer-events-none aria-disabled:opacity-40", BTN[v], extra);

export function Button({ variant = "primary", icon, iconLeft, className, children, loading, ...p }: ComponentProps<"button"> & { variant?: BtnStyle; icon?: IconName; iconLeft?: IconName; loading?: boolean }) {
  return (
    <button className={btnClass(variant, className)} aria-busy={loading || undefined} {...p} disabled={p.disabled || loading}>
      {iconLeft && !loading && <Icon name={iconLeft} size={18} />}
      {children}
      {loading ? <span className="btn-spinner" aria-hidden /> : icon && <Icon name={icon} size={18} />}
    </button>
  );
}
export function ButtonLink({ variant = "primary", icon, iconLeft, className, children, ...p }: ComponentProps<typeof Link> & { variant?: BtnStyle; icon?: IconName; iconLeft?: IconName }) {
  return (
    <Link className={btnClass(variant, className)} {...p}>
      {iconLeft && <Icon name={iconLeft} size={18} />}
      {children}
      {icon && <Icon name={icon} size={18} />}
    </Link>
  );
}

/* Field — Kind=Text|Select|Search; label always visible; Required/Optional explicit; error = 2px red border + icon + message */
/* `filter`: a list-view filter control. Filters are optional by nature, so no Required/Optional tag (design audit F14). */
export function FieldShell({ id, label, required = true, hint, error, children, className, filter }: { id: string; label: ReactNode; required?: boolean; hint?: ReactNode; error?: string | null; children: ReactNode; className?: string; filter?: boolean }) {
  return (
    <div className={cx("flex w-full flex-col gap-2", className)}>
      <div className="flex items-center gap-2">
        <label htmlFor={id} className="t-label-m flex-1 text-text-primary">{label}</label>
        {!filter && <span className="t-caption text-text-secondary">{required ? "Required" : "Optional"}</span>}
      </div>
      {children}
      {error ? (
        <p id={`${id}-err`} role="alert" className="t-caption flex items-center gap-1 text-status-error"><Icon name="alert-circle" size={16} />{error}</p>
      ) : hint ? (
        <p id={`${id}-hint`} className="t-caption text-text-secondary">{hint}</p>
      ) : null}
    </div>
  );
}
export const inputClass = (error?: boolean) =>
  cx(
    "ds-motion t-body-m block min-h-12 w-full rounded-ds-md bg-bg-surface px-4 py-3 text-text-primary placeholder:text-text-tertiary outline-none",
    "disabled:bg-bg-muted disabled:opacity-60",
    error ? "border-2 border-status-error px-[15px]" : "border border-border-strong focus:border-2 focus:border-border-focus focus:px-[15px]",
  );

export function TextField({ id, label, required = true, hint, error, className, filter, ...p }: Omit<ComponentProps<"input">, "id"> & { id: string; label: ReactNode; hint?: ReactNode; error?: string | null; filter?: boolean }) {
  if (filter) required = false;
  return (
    <FieldShell id={id} label={label} required={required} hint={hint} error={error} className={className} filter={filter}>
      {p.type === "date" ? (
        // Dates are always DD/MM/YYYY, whatever the device locale.
        <DateInput id={id} name={id} required={required} aria-invalid={!!error || undefined} aria-describedby={error ? `${id}-err` : hint ? `${id}-hint` : undefined} className={inputClass(!!error)} {...(p as Omit<typeof p, "type" | "value" | "defaultValue" | "onChange">)} value={p.value as string | undefined} defaultValue={p.defaultValue as string | undefined} onChange={p.onChange as never} />
      ) : (
        <input id={id} name={id} required={required} aria-invalid={!!error || undefined} aria-describedby={error ? `${id}-err` : hint ? `${id}-hint` : undefined} className={inputClass(!!error)} {...p} />
      )}
    </FieldShell>
  );
}

export function SelectField({ id, label, required = true, hint, error, options, placeholder, className, filter, ...p }: Omit<ComponentProps<"select">, "id"> & { id: string; label: ReactNode; hint?: ReactNode; error?: string | null; options: (string | { value: string; label: string })[]; placeholder?: string; filter?: boolean }) {
  if (filter) required = false;
  return (
    <FieldShell id={id} label={label} required={required} hint={hint} error={error} className={className} filter={filter}>
      <div className="relative">
        <select id={id} name={id} required={required} aria-invalid={!!error || undefined} className={cx(inputClass(!!error), "appearance-none pr-11")} {...p}>
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((o) => typeof o === "string" ? <option key={o} value={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <Icon name="chevron-down" size={20} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-text-primary" />
      </div>
    </FieldShell>
  );
}

/* Visibility — Public | BECCI members | Contact on request | Private | Never shown (system) */
export type Vis = "public" | "members" | "request" | "private" | "never";
export const VIS: Record<Vis, { label: string; icon: IconName; cls: string; help: string }> = {
  public: { label: "Public", icon: "globe", cls: "bg-status-success-bg text-status-success", help: "Anyone with your Passport link or QR can see this." },
  members: { label: "BECCI members", icon: "users", cls: "bg-status-info-bg text-status-info", help: "Only signed-in BECCI members can see this." },
  request: { label: "Contact on request", icon: "message", cls: "bg-status-warning-bg text-status-warning", help: "Hidden until you accept an enquiry. Visitors can send a message." },
  private: { label: "Private", icon: "lock", cls: "bg-bg-muted text-text-secondary", help: "Only you and authorised BECCI staff can see this." },
  never: { label: "Never shown", icon: "shield", cls: "bg-bg-muted text-text-secondary", help: "Protected by BECCI policy. This is never shown on your Passport." },
};
export function VisibilityPill({ mode, chevron = true, className }: { mode: Vis; chevron?: boolean; className?: string }) {
  const v = VIS[mode];
  return (
    <span className={cx("t-label-s inline-flex min-h-7 items-center gap-1 rounded-full px-2 py-1 whitespace-nowrap", v.cls, className)}>
      <Icon name={v.icon} size={16} />{v.label}{chevron && mode !== "never" && <Icon name="chevron-down" size={14} />}
    </span>
  );
}

/* Status — always dot + text; Self-declared = outline tone */
export type Tone = "neutral" | "info" | "success" | "warning" | "error" | "self";
const TONE: Record<Tone, [string, string]> = {
  neutral: ["bg-bg-muted text-text-secondary", "bg-text-tertiary"],
  info: ["bg-status-info-bg text-status-info", "bg-status-info"],
  success: ["bg-status-success-bg text-status-success", "bg-status-success"],
  warning: ["bg-status-warning-bg text-status-warning", "bg-status-warning"],
  error: ["bg-status-error-bg text-status-error", "bg-status-error"],
  self: ["bg-bg-surface border border-border-default text-text-secondary", "bg-text-tertiary"],
};
export function StatusPill({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cx("t-label-s inline-flex items-center gap-1 rounded-ds-sm px-2 py-[2px] whitespace-nowrap", TONE[tone][0], className)}>
      <span className={cx("size-1.5 rounded-full", TONE[tone][1])} aria-hidden />{children}
    </span>
  );
}

/* Alert — Tone=Info|Success|Warning|Error */
const ALERT: Record<"info" | "success" | "warning" | "error", [string, string, IconName]> = {
  info: ["bg-status-info-bg", "text-status-info", "info"],
  success: ["bg-status-success-bg", "text-status-success", "check-circle"],
  warning: ["bg-status-warning-bg", "text-status-warning", "alert-circle"],
  error: ["bg-status-error-bg", "text-status-error", "alert-circle"],
};
export function Alert({ tone = "info", title, children, className, id }: { tone?: keyof typeof ALERT; title: ReactNode; children?: ReactNode; className?: string; id?: string }) {
  const [bg, fg, ic] = ALERT[tone];
  return (
    <div id={id} role={tone === "error" ? "alert" : "status"} tabIndex={tone === "error" ? -1 : undefined} className={cx("flex items-start gap-3 rounded-ds-md px-4 py-3", bg, className)}>
      <Icon name={ic} size={20} className={fg} />
      <div className="flex min-w-0 flex-1 flex-col gap-1 t-body-s">
        <p className="font-medium text-text-primary">{title}</p>
        {children && <div className="text-text-primary">{children}</div>}
      </div>
    </div>
  );
}

/* Trust note — what BECCI does and does not do with data, before the sensitive step */
export function TrustNote({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx("flex items-start gap-3 rounded-ds-md border border-border-default bg-bg-subtle px-4 py-3", className)}>
      <Icon name="shield" size={20} className="text-text-secondary" />
      <p className="t-body-s flex-1 text-text-secondary">{children}</p>
    </div>
  );
}

/* Progress */
/* `bare`: the bar alone, for when the percentage is already shown large beside it (label becomes the accessible name). */
export function Progress({ label, value, className, bare }: { label: ReactNode; value: number; className?: string; bare?: boolean }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className={cx("flex flex-col gap-2", className)}>
      {!bare && <div className="t-label-m flex"><span className="flex-1 text-text-primary">{label}</span><span className="text-text-accent">{v}%</span></div>}
      <div className="h-1.5 overflow-hidden rounded-[3px] bg-border-subtle" role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} aria-label={bare && typeof label === "string" ? label : undefined}>
        <div className="ds-motion h-1.5 rounded-[3px] bg-action-primary" style={{ width: `${v}%` }} />
      </div>
    </div>
  );
}

/* Avatar — Size=S(40)|M(64)|L(120) */
export function Avatar({ name, src, size = "s", className }: { name: string; src?: string | null; size?: "s" | "m" | "l"; className?: string }) {
  const px = { s: "size-10 t-label-s", m: "size-16 t-h3", l: "size-[120px] t-display-m" }[size];
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");
  return src
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={src} alt="" className={cx("shrink-0 rounded-full object-cover", px, className)} />
    : <span aria-hidden className={cx("inline-flex shrink-0 items-center justify-center rounded-full bg-bg-accent-soft text-text-accent", px, className)}>{initials}</span>;
}

/* Card surface — 1px border/default hairline, radius 12, no shadow */
export function Card({ className, children, as: As = "div", ...p }: { className?: string; children: ReactNode; as?: "div" | "section" | "article" } & Record<string, unknown>) {
  return <As className={cx("card-ds rounded-ds-lg border border-border-default bg-bg-surface", className)} {...p}>{children}</As>;
}

/* Page header (member portal placement system): title, short description, actions on the right.
   The global header shows the breadcrumb on desktop; the overline is shown as a small crumb on phones only. */
export function PageHeader({ overline, title, lead, actions }: { overline?: ReactNode; title: ReactNode; lead?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between sm:gap-8" data-page-header>
      <div className="flex min-w-0 max-w-[720px] flex-col gap-1.5">
        {overline && <p className="t-label-s text-text-tertiary lg:hidden">{overline}</p>}
        <h1 className="page-title">{title}</h1>
        {lead && <p className="t-body-m max-w-[620px] text-text-secondary">{lead}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2 sm:max-w-[60%] sm:justify-end">{actions}</div>}
    </header>
  );
}

/** Section tag above a page title (entry-page style): navy pill label. */
export function PageChip({ children }: { children: ReactNode }) {
  return <span className="inline-flex w-fit items-center rounded-full border border-action-primary/25 bg-bg-surface px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-action-primary">{children}</span>;
}

/* Member page frame: (back link) + H1 + description, same placement as PageHeader. Sub-pages get a back link. */
export function MemberPage({ crumb, title, lead, back, aside, children, wide }: { crumb: string; title: ReactNode; lead?: ReactNode; back?: string; aside?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <main className="flex w-full min-w-0 max-w-[1280px] flex-col gap-8 px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8">
      <header className="flex max-w-[860px] flex-col gap-1.5" data-page-header>
        {back && <Link href={back} className="t-label-s mb-1 flex min-h-8 w-fit items-center gap-1 text-text-tertiary hover:text-text-primary lg:hidden"><Icon name="chevron-left" size={16} />{crumb}</Link>}
        <h1 className="page-title">{title}</h1>
        {lead && <p className="t-body-m max-w-[620px] text-text-secondary">{lead}</p>}
      </header>
      {aside ? <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,640px)_320px]">{children}<div className="flex flex-col gap-4">{aside}</div></div> : <div className={wide ? "max-w-[1120px]" : "max-w-[640px]"}>{children}</div>}
    </main>
  );
}

/* Grouped settings list (Figma T4): overline section headers + chevron rows */
export function GroupList({ groups }: { groups: { title: string; rows: { title: ReactNode; sub?: ReactNode; href?: string; download?: boolean; danger?: boolean; trailing?: ReactNode }[] }[] }) {
  return (
    <div className="-mx-4 overflow-hidden border-y border-border-default bg-bg-surface sm:mx-0 sm:rounded-ds-lg sm:border sm:px-5">
      {groups.map((g) => (
        <section key={g.title}>
          <h2 className="t-overline bg-bg-page px-4 py-3 text-text-tertiary sm:bg-transparent sm:px-2 sm:pb-2 sm:pt-4">{g.title}</h2>
          <ul>
            {g.rows.map((r, i) => {
              const inner = (
                <>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className={cx("t-body-m", r.danger ? "text-status-error" : "text-text-primary")}>{r.title}</span>
                    {r.sub && <span className="t-caption text-text-secondary">{r.sub}</span>}
                  </span>
                  {r.trailing ?? (r.href && <Icon name="chevron-right" size={20} className="text-text-secondary" />)}
                </>
              );
              const cls = "ds-motion flex min-h-[66px] items-center gap-3 border-t border-border-subtle px-4 py-3 sm:px-2";
              return <li key={i}>{r.href ? (r.download ? <a href={r.href} download className={cx(cls, "hover:bg-bg-subtle")}>{inner}</a> : <Link href={r.href} className={cx(cls, "hover:bg-bg-subtle")}>{inner}</Link>) : <div className={cls}>{inner}</div>}</li>;
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

/* List row — Trailing=Chevron|Visibility|Value */
export function ListRow({ icon, title, sub, trailing, href }: { icon?: IconName; title: ReactNode; sub?: ReactNode; trailing?: ReactNode; href?: string }) {
  const inner = (
    <>
      {icon && <span className="flex size-10 items-center justify-center rounded-ds-md bg-bg-accent-soft text-text-accent"><Icon name={icon} size={20} /></span>}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="t-body-m-strong truncate text-text-primary">{title}</span>
        {sub && <span className="t-body-s truncate text-text-secondary">{sub}</span>}
      </span>
      {trailing ?? (href && <Icon name="chevron-right" size={20} className="text-text-tertiary" />)}
    </>
  );
  const cls = "ds-motion flex min-h-[75px] items-center gap-4 border-b border-border-subtle px-4 py-4 last:border-b-0";
  return href ? <Link href={href} className={cx(cls, "hover:bg-bg-subtle")}>{inner}</Link> : <div className={cls}>{inner}</div>;
}

/* Empty state */
export function EmptyState({ icon = "info", title, children, action }: { icon?: IconName; title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 px-4 py-6 sm:flex-row sm:items-center sm:gap-4 sm:px-5" data-empty>
      <span className="flex size-10 shrink-0 items-center justify-center rounded-[8px] border border-border-default text-text-secondary"><Icon name={icon} size={20} /></span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="t-body-m font-medium text-text-primary">{title}</p>
        {children && <p className="t-body-s max-w-[560px] text-text-secondary">{children}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/* Skeleton/List */
export function SkeletonList({ rows = 3 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4">
          <span className="size-10 animate-pulse rounded-ds-md bg-bg-muted" />
          <span className="flex flex-1 flex-col gap-2"><span className="h-3 w-1/2 animate-pulse rounded bg-bg-muted" /><span className="h-3 w-1/3 animate-pulse rounded bg-bg-muted" /></span>
        </div>
      ))}
    </div>
  );
}

/* Statement band — navy band with serif statement + gold signature line (Size=Mobile|Desktop) */
export function StatementBand({ overline, statement, children }: { overline?: ReactNode; statement: ReactNode; children?: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 bg-bg-inverse px-4 py-8 md:px-12 md:py-12">
      {overline && <p className="t-overline text-text-on-inverse-muted">{overline}</p>}
      <p className="t-display-m md:t-display-l max-w-[720px] text-text-on-inverse">{statement}</p>
      <span className="h-0.5 w-12 bg-signature-gold" aria-hidden />
      {children && <div className="t-body-m max-w-[640px] text-text-on-inverse-muted">{children}</div>}
    </section>
  );
}

/* KPI row — one number per tile, hairline dividers inside one panel, tabular numerals; a tile links to its list.
   Used for every metric strip (member Referrals/Growth/Biz Connect, admin dashboard/reports). Design audit F5/F6. */
/* Numbers animate via <KpiNumber>: pass `value` as a number (with `format` for ₹ or %). Strings render as given. */
export type Kpi = { label: string; value: ReactNode; format?: "number" | "inr" | "percent"; href?: string; note?: ReactNode };
export function KpiRow({ items, className }: { items: Kpi[]; className?: string }) {
  const cols = { 1: "md:grid-cols-1", 2: "md:grid-cols-2", 3: "md:grid-cols-3", 4: "md:grid-cols-4", 5: "md:grid-cols-5", 6: "md:grid-cols-6" }[Math.min(6, Math.max(1, items.length))];
  return (
    <div className={cx("grid grid-cols-2 gap-px overflow-hidden rounded-ds-lg border border-border-default bg-border-default [&>*:last-child:nth-child(odd)]:col-span-2 md:[&>*:last-child:nth-child(odd)]:col-span-1", cols, className)}>
      {items.map((k) => {
        const body = (
          <>
            <p className="t-body-s text-text-secondary">{k.label}</p>
            <p className="t-h2 tabular-nums text-text-primary">{typeof k.value === "number" ? <KpiNumber value={k.value} format={k.format} /> : k.value}</p>
            {k.note && <p className="t-caption text-text-tertiary">{k.note}</p>}
          </>
        );
        return k.href
          ? <Link key={k.label} href={k.href} className="ds-motion flex min-h-[88px] flex-col gap-1 bg-bg-surface px-5 py-4 hover:bg-bg-subtle">{body}</Link>
          : <div key={k.label} className="flex min-h-[88px] flex-col gap-1 bg-bg-surface px-5 py-4">{body}</div>;
      })}
    </div>
  );
}

export { cx };
