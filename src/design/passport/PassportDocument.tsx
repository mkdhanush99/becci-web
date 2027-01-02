// Figma S2 Public Passport (16:2 desktop, 17:340 mobile), S2 student (40:1677 / 17:254), S3 member-only (40:2127 / 17:435).
// Renders only what is in PassportView — the server has already filtered it for this viewer. Empty sections are omitted.
import { VerifiedTick } from "@/design/VerifiedTick";
import Link from "next/link";
import type { ReactNode } from "react";
import type { PassportSectionKey, PassportView } from "@/lib/passport-types";
import { Avatar, Icon, Logo, StatusPill, cx } from "@/design/ui";
import type { IconName } from "@/design/icon-data";

export function PublicTopBar({ signedIn }: { signedIn: boolean }) {
  return (
    <header className="bg-bg-inverse">
      <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between px-4 md:px-8 md:h-[52px] xl:px-0">
        <span className="flex items-center gap-3"><Logo tone="white" className="h-5 w-[82px]" /><span className="t-label-m text-text-on-inverse-muted">Digital Passport</span></span>
        {!signedIn && <Link href="/sign-in" className="t-label-m ds-motion flex min-h-11 items-center rounded-ds-sm px-2 text-text-on-inverse underline-offset-4 hover:bg-bg-inverse-raised hover:underline">Sign in</Link>}
      </div>
    </header>
  );
}

/** Page frame for public Passport routes (the Passport, its gates and the enquiry form): skip link, top bar, main. */
export function PublicShell({ signedIn, children, skipLabel = "Skip to the Passport" }: { signedIn: boolean; children: ReactNode; skipLabel?: string }) {
  return (
    <div className="bdp flex min-h-dvh flex-col bg-bg-page">
      <a href="#passport-main" className="t-label-m sr-only z-50 rounded-ds-md bg-bg-surface px-4 py-3 text-text-primary focus:not-sr-only focus:fixed focus:left-4 focus:top-2">{skipLabel}</a>
      <PublicTopBar signedIn={signedIn} /><div id="passport-main" tabIndex={-1} className="flex-1 outline-none">{children}</div>
    </div>
  );
}

function QrCard({ view, caption }: { view: PassportView; caption?: string }) {
  return (
    <div className="flex w-[228px] shrink-0 flex-col items-center gap-2 rounded-ds-lg bg-bg-surface p-5">
      {/* Server-generated SVG that encodes only view.url */}
      <div className="size-[136px] [&>svg]:size-full" role="img" aria-label="QR code for this Passport link" dangerouslySetInnerHTML={{ __html: view.qrSvg }} />
      <p className="t-caption max-w-full break-all text-center text-text-secondary">{view.url.replace(/^https?:\/\//, "")}</p>
      {caption && <p className="t-caption text-text-tertiary">{caption}</p>}
    </div>
  );
}

export function PassportHeader({ view }: { view: PassportView }) {
  const p = view.person;
  return (
    <section className="bg-bg-inverse text-text-on-inverse">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-8 px-4 md:px-8 pb-10 pt-8 md:pt-12 lg:flex-row lg:items-start lg:justify-between xl:px-0 lg:pb-[70px] lg:pt-[60px]">
        <div className="flex min-w-0 flex-col gap-6">
          <p className="t-overline tracking-[4px] text-text-on-inverse-muted">BECCI Digital Passport</p>
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:gap-7">
            <div className="flex flex-col gap-5">
              <Avatar name={p.name} src={p.avatarUrl} size="l" className="!size-24 font-[family-name:var(--font-serif4)] md:!size-[120px]" />
              <span className="h-0.5 w-12 bg-signature-gold md:w-16" aria-hidden />
            </div>
            <div className="flex min-w-0 flex-col gap-2 md:-mt-6">
              <h1 className="t-display-l break-words lg:text-[44px] lg:leading-[52px]">{p.name}{p.verified && <VerifiedTick size={28} className="ml-2 -mt-1 text-signature-gold" title="Identity verified with DigiLocker" />}</h1>
              <p className="t-body-l text-text-on-inverse-muted">{p.headline}</p>
              {p.place && <p className="t-body-s flex items-center gap-2 text-text-on-inverse-muted"><Icon name="map-pin" size={16} />{p.place}</p>}
            </div>
          </div>
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-10 md:flex md:flex-wrap">
            {view.passportId && <Fact k="Passport ID" v={view.passportId} />}
            {p.roles.length > 0 && <Fact k="Roles" v={p.roles.join(" · ")} />}
            <Fact k="Registered with BECCI" v={`${p.verified ? "Identity verified" : "Mobile confirmed"} · ${p.registeredSince}`} />
          </dl>
        </div>
        <div className="hidden lg:block"><QrCard view={view} /></div>
      </div>
    </section>
  );
}
const Fact = ({ k, v }: { k: string; v: string }) => (
  <div className="flex flex-col gap-1"><dt className="t-overline text-text-on-inverse-muted">{k}</dt><dd className="t-body-m-strong text-text-on-inverse">{v}</dd></div>
);

function Section({ id, over, title, children }: { id: string; over: string; title?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="flex scroll-mt-6 flex-col gap-4">
      <div className="flex flex-col gap-1">
        <p className="t-overline text-text-tertiary">{over}</p>
        <h2 id={`${id}-h`} className="t-display-m text-text-primary max-md:text-[24px] max-md:leading-[32px]">{title ?? over}</h2>
      </div>
      {children}
    </section>
  );
}
const SelfDeclared = ({ label }: { label: string }) => <StatusPill tone="self">{label}</StatusPill>;
const RegBadge = ({ badge }: { badge: { kind: "self-declared" | "verified"; label: string } }) =>
  badge.kind === "verified" ? <StatusPill tone="success">{badge.label}</StatusPill> : <SelfDeclared label={badge.label} />;

const LINK_ICON: Record<string, IconName> = { Website: "globe", Instagram: "image", Facebook: "users", LinkedIn: "briefcase", YouTube: "image", WhatsApp: "message", X: "message" };

export function PassportSections({ view, compact = false }: { view: PassportView; compact?: boolean }) {
  const out: ReactNode[] = [];
  for (const k of view.sections) {
    const node = renderSection(k, view, compact);
    if (node) out.push(node);
  }
  return <div className="flex flex-col gap-14">{out}</div>;
}

function renderSection(k: PassportSectionKey, v: PassportView, compact: boolean): ReactNode {
  switch (k) {
    case "about": return v.about && (
      <Section key={k} id="about" over="About" title={v.about.title ?? "About"}>
        {v.about.body.split(/\n\n+/).map((b, i) => <p key={i} className="t-body-l whitespace-pre-line text-text-secondary">{b}</p>)}
      </Section>);
    case "enterprise": { const e = v.enterprise; if (!e) return null;
      const cells = ([["Category", e.category], ["Constitution", e.constitution], ["Established", e.established], ["Serves", e.serves]] as [string, string | null][]).filter(([, x]) => x);
      return (
        <Section key={k} id="enterprise" over="Enterprise" title={e.name}>
          {cells.length > 0 && (
            <dl className={cx("grid gap-px overflow-hidden rounded-ds-lg border border-border-default bg-border-default", cells.length > 1 && "grid-cols-2", cells.length > 2 && "xl:grid-cols-4")}>
              {cells.map(([label, val]) => (
                <div key={label} className="flex flex-col gap-1 bg-bg-surface p-4">
                  <dt className="t-caption text-text-tertiary">{label}</dt><dd className="t-body-m text-text-primary">{val}</dd>
                </div>
              ))}
            </dl>
          )}
          {e.registrations.map((r) => (
            <p key={r.label} className="t-body-s flex flex-wrap items-center gap-2 text-text-secondary">{r.label} {r.maskedValue}<RegBadge badge={r.badge} /></p>
          ))}
        </Section>); }
    case "catalogue": { const c = v.catalogue; if (!c) return null;
      return (
        <Section key={k} id="catalogue" over="Catalogue" title="Featured products">
          {c.items.some((it) => it.imageUrl) ? (
            <ul className={cx("grid gap-x-10 gap-y-8", compact ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1 sm:grid-cols-2 md:grid-cols-3")}>
              {c.items.map((it, i) => (
                <li key={i} className="flex flex-col gap-2">
                  {it.imageUrl
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={it.imageUrl} alt="" className="aspect-[4/3] w-full rounded-ds-md object-cover" />
                    : <div className="aspect-[4/3] w-full rounded-ds-md bg-bg-muted" aria-hidden />}
                  <p className="t-body-m-strong mt-2 text-text-primary">{it.name}</p>
                  {it.variant && <p className="t-caption text-text-tertiary">{it.variant}</p>}
                  <div className="flex items-center justify-between gap-3">
                    <p className={cx("t-body-s tabular-nums", it.price ? "font-medium text-text-primary" : "text-text-tertiary")}>{it.price ?? it.priceNote ?? ""}</p>
                    {it.enquireHref && <Link href={it.enquireHref} className="t-label-m flex items-center gap-1 text-text-accent hover:underline">Enquire<Icon name="arrow-right" size={14} /></Link>}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            // No public photographs: a price list, not a wall of empty picture frames.
            <ul className="flex flex-col divide-y divide-border-subtle border-y border-border-subtle">
              {c.items.map((it, i) => (
                <li key={i} className="flex items-baseline justify-between gap-4 py-3">
                  <span className="min-w-0"><span className="t-body-m-strong block text-text-primary">{it.name}</span>{it.variant && <span className="t-caption block text-text-tertiary">{it.variant}</span>}</span>
                  <span className="flex shrink-0 items-baseline gap-4">
                    <span className={cx("t-body-s tabular-nums", it.price ? "font-medium text-text-primary" : "text-text-tertiary")}>{it.price ?? it.priceNote ?? ""}</span>
                    {it.enquireHref && <Link href={it.enquireHref} className="t-label-m flex items-center gap-1 text-text-accent hover:underline">Enquire<Icon name="arrow-right" size={14} /></Link>}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {c.totalPublic > c.items.length && (c.viewAllHref
            ? <Link href={c.viewAllHref} className="t-label-m text-text-accent hover:underline">View all {c.totalPublic} products</Link>
            : <p className="t-body-s text-text-tertiary">Showing {c.items.length} of {c.totalPublic} products.</p>)}
        </Section>); }
    case "services": return v.services && (
      <Section key={k} id="services" over="Services" title="Services">
        <ul className="flex flex-col divide-y divide-border-default">
          {v.services.items.map((s, i) => <li key={i} className="flex flex-col gap-1 py-3"><p className="t-body-m-strong text-text-primary">{s.name}</p>{s.detail && <p className="t-body-s text-text-tertiary">{s.detail}</p>}</li>)}
        </ul>
      </Section>);
    case "hours": return v.hours && (
      <Section key={k} id="hours" over="Hours" title="Hours and service area">
        <ul className="flex flex-col gap-1">{v.hours.lines.map((l, i) => <li key={i} className="t-body-m flex items-center gap-2 text-text-secondary"><Icon name="clock" size={16} className="text-text-tertiary" />{l}</li>)}</ul>
        {v.hours.serviceArea && <p className="t-body-m flex items-center gap-2 text-text-secondary"><Icon name="map-pin" size={16} className="text-text-tertiary" />Serves {v.hours.serviceArea}</p>}
      </Section>);
    case "locations": return v.locations && (
      <Section key={k} id="locations" over="Locations" title="Where to find us">
        <ul className="flex flex-col gap-2">{v.locations.lines.map((l, i) => <li key={i} className="t-body-m flex items-start gap-2 text-text-secondary"><Icon name="map-pin" size={18} className="mt-0.5 text-text-tertiary" />{l}</li>)}</ul>
      </Section>);
    case "networking": { const n = v.networking; if (!n) return null;
      const cols = ([["I offer", n.offer], ["I seek", n.seek]] as [string, string[]][]).filter(([, l]) => l.length);
      return (
        <Section key={k} id="networking" over="Networking" title="Open to">
          {cols.length > 0 && (
            <div className={cx("grid gap-6", cols.length > 1 && "sm:grid-cols-2")}>
              {cols.map(([t, items]) => (
                <div key={t} className="flex flex-col gap-3 rounded-ds-lg border border-border-default bg-bg-surface p-6">
                  <h3 className="t-h4 text-text-primary">{t}</h3>
                  <ul className="flex flex-col gap-2">{items.map((x) => <li key={x} className="t-body-m flex items-start gap-3 text-text-primary"><Icon name="check" size={18} className="mt-0.5 text-text-accent" />{x}</li>)}</ul>
                </div>
              ))}
            </div>
          )}
          {n.availability && <p className="t-body-s text-text-secondary">Currently: {n.availability}</p>}
        </Section>); }
    case "credentials": return v.credentials && (
      <Section key={k} id="credentials" over="Credentials" title="Recognition">
        <ul className="flex flex-col divide-y divide-border-default">
          {v.credentials.items.map((c, i) => (
            <li key={i} className="flex items-start gap-4 py-4">
              <Icon name="award" size={20} className="mt-0.5 text-text-accent" />
              <div className="flex min-w-0 flex-1 flex-col gap-1"><p className="t-body-m-strong text-text-primary">{c.title}</p>{(c.issuer || c.year) && <p className="t-caption text-text-tertiary">{[c.issuer, c.year].filter(Boolean).join(" · ")}</p>}</div>
              <SelfDeclared label={c.badge.label} />
            </li>
          ))}
        </ul>
      </Section>);
    case "presence": return v.presence && (
      <Section key={k} id="presence" over="Find us" title="Online">
        <ul className="flex flex-wrap gap-3">
          {v.presence.links.map((l, i) => (
            <li key={i}><a href={l.href} target="_blank" rel="noopener noreferrer nofollow" className="t-body-m flex min-h-11 items-center gap-2 rounded-ds-md border border-border-default bg-bg-surface px-4 text-text-primary hover:border-border-strong">
              <Icon name={LINK_ICON[l.label] ?? "link"} size={18} />{l.label === "Website" ? l.display : `${l.label} · ${l.display}`}
            </a></li>
          ))}
        </ul>
      </Section>);
    case "education": { const e = v.education; if (!e) return null;
      return (
        <Section key={k} id="education" over="Education" title={e.institution}>
          {e.course && <p className="t-body-l text-text-secondary">{e.course}</p>}
          {e.completion && <p className="t-body-s text-text-tertiary">{e.completion}</p>}
        </Section>); }
    case "membersOnly": return v.membersOnly && (
      <Section key={k} id="members-only" over="For BECCI members" title="Member details">
        <dl className="flex flex-col divide-y divide-border-default rounded-ds-lg border border-border-default bg-bg-surface px-5">
          {v.membersOnly.fields.map((f) => <div key={f.label} className="flex flex-col gap-1 py-3 sm:flex-row sm:gap-6"><dt className="t-body-s w-40 shrink-0 text-text-tertiary">{f.label}</dt><dd className="t-body-m text-text-primary">{f.value}</dd></div>)}
        </dl>
        <p className="t-caption flex items-center gap-2 text-text-tertiary"><Icon name="users" size={16} />Shown only to signed-in BECCI members.</p>
      </Section>);
  }
  return null;
}

export function PassportFooter() {
  return (
    <footer className="bg-bg-muted">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-3 px-4 md:px-8 py-8 xl:px-0">
        <p className="t-caption max-w-[1100px] text-text-secondary">Information on this Passport is provided by the member and shown according to their privacy settings. Items marked “self-declared” have not been verified by BECCI. Content moderation is not an endorsement. Registration with BECCI is not the same as BECCI membership.</p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2"><Logo className="h-4 w-[66px]" lazy />
          <a href="mailto:grievance@becci.in?subject=Report%20a%20Passport" className="t-caption inline-flex min-h-11 items-center text-text-accent hover:underline">Report this profile</a>
          <span className="text-text-tertiary" aria-hidden>·</span>
          <Link href="/privacy" className="t-caption inline-flex min-h-11 items-center text-text-accent hover:underline">Privacy notice</Link>
        </div>
      </div>
    </footer>
  );
}

/** S2-Pr gates (17:535 / 40:2586 members-only; 17:576 / 40:2612 not available). */
export function MembersOnlyGate({ next }: { next: string }) {
  return (
    <div className="flex min-h-[calc(100svh-56px)] flex-col items-center bg-bg-inverse px-4 pt-24 text-center text-text-on-inverse md:pt-32">
      <span className="flex size-16 items-center justify-center rounded-full border border-signature-gold"><Icon name="users" size={26} /></span>
      <h1 className="t-display-m mt-6 max-w-[560px]">This Passport is shared with BECCI members only</h1>
      <p className="t-body-m mt-4 max-w-[560px] text-text-on-inverse-muted">Sign in with your registered mobile to view it. Registration is free.</p>
      <Link href={`/sign-in?next=${encodeURIComponent(next)}`} className="t-label-m mt-6 inline-flex min-h-12 items-center gap-2 rounded-ds-md bg-bg-surface px-6 text-text-primary hover:bg-bg-muted">Sign in to view<Icon name="arrow-right" size={18} /></Link>
      <Link href="/register" className="t-label-m mt-5 flex min-h-11 items-center text-text-on-inverse-muted hover:text-text-on-inverse hover:underline">Register with BECCI</Link>
    </div>
  );
}
export function NotAvailable() {
  return (
    <div className="flex min-h-[calc(100svh-56px)] flex-col items-center bg-bg-page px-4 pt-24 text-center md:pt-32">
      <span className="flex size-16 items-center justify-center rounded-full bg-bg-muted text-text-secondary"><Icon name="eye-off" size={26} /></span>
      <h1 className="t-h2 mt-6 text-text-primary">This Passport is not available</h1>
      <p className="t-body-m mt-3 max-w-[460px] text-text-secondary">The link may have changed, or the member has chosen not to share their profile right now. No details are shown.</p>
      <a href="https://becci.in" className="t-label-m mt-6 inline-flex min-h-11 items-center rounded-ds-md border border-border-strong bg-bg-surface px-5 text-text-primary hover:bg-bg-muted">Go to becci.in</a>
    </div>
  );
}

/** Compact card used for the S0/S1 preview and the share dialog (Figma 18:648 right column). */
export function MiniPassport({ view }: { view: PassportView }) {
  const rows: [string, string][] = [];
  for (const k of view.sections) {
    if (k === "about" && view.about) rows.push(["About", view.about.title ?? view.about.body]);
    if (k === "enterprise" && view.enterprise) rows.push(["Enterprise", view.enterprise.name]);
    if (k === "catalogue" && view.catalogue) rows.push(["Featured products", view.catalogue.items.slice(0, 3).map((i) => i.name).join(" · ")]);
    if (k === "services" && view.services) rows.push(["Services", view.services.items.slice(0, 3).map((i) => i.name).join(" · ")]);
    if (k === "hours" && view.hours) rows.push(["Hours", view.hours.lines[0] ?? view.hours.serviceArea ?? ""]);
    if (k === "locations" && view.locations) rows.push(["Locations", view.locations.lines[0]]);
    if (k === "networking" && view.networking) rows.push(["Open to", [...view.networking.seek, ...view.networking.offer].slice(0, 3).join(" · ") || view.networking.availability || ""]);
    if (k === "credentials" && view.credentials) rows.push(["Credentials", view.credentials.items.slice(0, 2).map((c) => c.title).join(" · ")]);
    if (k === "presence" && view.presence) rows.push(["Find us", view.presence.links.map((l) => l.label).join(" · ")]);
    if (k === "education" && view.education) rows.push(["Education", view.education.institution]);
    if (k === "membersOnly" && view.membersOnly) rows.push(["For BECCI members", view.membersOnly.fields.map((f) => f.label).join(" · ")]);
  }
  return (
    <div data-passport-doc className="overflow-hidden rounded-ds-lg border border-border-default bg-bg-surface">
      <div className="flex flex-col gap-3 bg-bg-inverse px-6 pb-6 pt-6 text-text-on-inverse">
        <Logo tone="white" className="h-4 w-[60px]" />
        <p className="t-overline tracking-[4px] text-text-on-inverse-muted">BECCI Digital Passport</p>
        <div className="flex items-center gap-4">
          <Avatar name={view.person.name} src={view.person.avatarUrl} size="m" />
          <div className="min-w-0"><p className="t-display-m flex min-w-0 items-center gap-1.5"><span className="truncate">{view.person.name}</span>{view.person.verified && <VerifiedTick size={18} className="text-signature-gold" title="Identity verified with DigiLocker" />}</p><p className="t-body-s truncate text-text-on-inverse-muted">{view.person.headline}</p></div>
        </div>
        <span className="h-px w-10 bg-signature-gold" aria-hidden />
      </div>
      {rows.length
        ? <dl className="flex flex-col gap-3 px-6 py-5">{rows.map(([k, val]) => <div key={k} className="flex min-w-0 flex-col gap-0.5"><dt className="t-overline text-text-tertiary">{k}</dt><dd className="t-body-s truncate text-text-primary">{val}</dd></div>)}</dl>
        : <p className="t-body-s px-6 py-5 text-text-tertiary">Nothing added yet beyond the name card.</p>}
    </div>
  );
}
