// Discover tab: where members find work and people. Leads with BECCI Engine records (tenders, schemes, business
// opportunities) matched to the member, then Biz Connect, then the member-to-member ways to grow, then every service.
// Real records and counts only; data freshness is shown; relevance is a guide, never an eligibility decision.
import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { getOff } from "@/lib/visibility-server";
import { linkOff } from "@/lib/visibility";
import { ALL_SERVICES, SERVICE_CATEGORIES } from "@/lib/services";
import { curatedFor, dataFreshness } from "@/lib/engine/discover";
import { displayTitle } from "@/lib/engine/map";
import { istDate } from "@/lib/growth-policy";
import { ago } from "@/lib/member-view";
import { Head, LargeTitle, OppCard, Rail, type Opp } from "@/design/app";
import { SearchTrigger, ServiceDirectory } from "@/design/services-client";
import { Icon, cx } from "@/design/ui";
import type { IconName } from "@/design/icon-data";

export const metadata: Metadata = { title: "Discover" };
export const dynamic = "force-dynamic";

const OPEN = { hidden: false, status: { notIn: ["closed", "expired", "cancelled"] } };
const SEL = { id: true, kind: true, title: true, department: true, authority: true, source: true, state: true, deadline: true } as const;
type Row = { id: string; kind: string; title: string; department: string; authority: string; source: string; state: string; deadline: string };
const opp = (r: Row, reason?: string): Opp => ({ id: r.id, kind: r.kind, title: displayTitle(r.title, r.department, r.authority), authority: r.authority || r.department, source: r.source, state: r.state, deadline: r.deadline, reason });

export default async function DiscoverTab() {
  const m = await requireMember();
  const off = await getOff();
  const isOff = (h: string) => linkOff(h, off);
  const today = istDate();
  const categories = SERVICE_CATEGORIES.map((c) => ({ ...c, services: c.services.filter((s) => !isOff(s.href)) })).filter((c) => c.services.length);

  const [curated, closing, schemes, counts, fresh, refToAck, openReqs, exch, chapters] = await Promise.all([
    curatedFor(m.id).then((c) => c.items.slice(0, 8)).catch(() => null),
    db.engineRecord.findMany({ where: { ...OPEN, kind: "tender", deadline: { gte: today } }, orderBy: { deadline: "asc" }, take: 8, select: SEL }).catch(() => []),
    db.engineRecord.findMany({ where: { ...OPEN, kind: "scheme", OR: [{ deadline: "" }, { deadline: { gte: today } }] }, orderBy: { publishedOn: "desc" }, take: 8, select: SEL }).catch(() => []),
    db.engineRecord.groupBy({ by: ["kind"], where: { ...OPEN, OR: [{ deadline: "" }, { deadline: { gte: today } }] }, _count: true }).catch(() => []),
    dataFreshness().catch(() => ({ lastSync: null })),
    db.referral.count({ where: { toId: m.id, status: "SUBMITTED" } }).catch(() => 0),
    db.listing.count({ where: { kind: { in: ["BUY", "RFQ"] }, status: "approved", memberId: { not: m.id } } }).catch(() => 0),
    db.listing.count({ where: { kind: "SELL", status: "approved", memberId: { not: m.id } } }).catch(() => 0),
    db.chapter.count({ where: { status: "active" } }).catch(() => 0),
  ]);
  const n = (k: string) => counts.find((c) => c.kind === k)?._count ?? 0;
  const forYou = (curated ?? []).map((c) => opp(c.row, c.reasons[0]));

  // Chips jump straight into the Engine's own tabs and the member-to-member services.
  const chips = ([
    { href: "/discover", label: "For you", icon: "star" },
    { href: "/discover?tab=tenders", label: "Tenders", icon: "file-text", n: n("tender") },
    { href: "/discover?tab=schemes", label: "Schemes", icon: "award", n: n("scheme") },
    { href: "/discover?tab=business", label: "Business opportunities", icon: "briefcase", n: n("opportunity") },
    { href: "/discover?tab=saved", label: "Saved", icon: "heart" },
  ] as { href: string; label: string; icon: IconName; n?: number }[]).filter((c) => !isOff(c.href));
  const grow = ([
    { href: "/referrals", label: "Referrals", line: refToAck ? `${refToAck} to acknowledge` : "Give and receive leads", icon: "share", warn: refToAck > 0 },
    { href: "/requirements", label: "Requirements", line: openReqs ? `${openReqs} open from members` : "Post what you need", icon: "search" },
    { href: "/exchange", label: "Opportunity Exchange", line: exch ? `${exch} offers from members` : "Offers shared by members", icon: "star" },
    { href: "/consortiums", label: "Consortiums", line: "Bid together on larger work", icon: "users" },
    { href: "/partnerships", label: "Partnerships", line: "Find a business partner", icon: "link" },
    { href: "/opportunities", label: "BECCI programmes", line: "Run by the chamber", icon: "flag" },
  ] as { href: string; label: string; line: string; icon: IconName; warn?: boolean }[]).filter((g) => !isOff(g.href));

  return (
    <main className="mx-auto flex w-full max-w-[1100px] flex-col gap-8 px-4 pb-16 pt-4 sm:px-6 lg:px-8 lg:pt-8" data-services-page data-discover-tab>
      <div className="flex flex-col gap-4">
        <LargeTitle title="Discover" line="Tenders, schemes and business from members, in one place." />
        <SearchTrigger label="Search tenders, members, services" />
        <nav aria-label="Browse" className="app-scroll -mx-4 flex gap-2 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:flex-wrap lg:px-0" data-discover-chips>
          {chips.map((c, i) => (
            <Link key={c.href} href={c.href} className={cx("app-press t-label-m inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4", i === 0 ? "border-action-primary bg-action-primary text-text-on-inverse" : "border-border-default bg-bg-surface text-text-primary")}>
              <Icon name={c.icon} size={16} className={i === 0 ? "text-signature-gold" : "text-text-accent"} />{c.label}{c.n ? <span className={cx("tabular-nums", i === 0 ? "text-text-on-inverse-muted" : "text-text-tertiary")}>{c.n}</span> : null}
            </Link>
          ))}
        </nav>
      </div>

      {/* 1. Matched to the member (BECCI Engine curation). */}
      <section aria-labelledby="for-you" className="flex flex-col gap-3" data-discover-foryou>
        <Head id="for-you" title="Matched to your business" line={fresh.lastSync ? `From official and public sources · updated ${ago(fresh.lastSync)}` : "From official and public sources"} href="/discover" />
        {forYou.length ? <Rail label="Matched opportunities">{forYou.map((o, i) => <OppCard key={o.id} o={o} today={today} from="for-you" i={i} />)}</Rail> : (
          <Link href="/profile/completion" className="app-press flex min-h-16 items-center gap-3 rounded-[16px] border border-dashed border-border-default bg-bg-surface px-4 py-4">
            <Icon name="sliders" size={22} className="shrink-0 text-text-accent" />
            <span className="flex min-w-0 flex-1 flex-col"><span className="t-body-m-strong text-text-primary">{curated === null ? "Couldn’t load your matches" : "No strong matches yet"}</span><span className="t-body-s text-text-secondary">{curated === null ? "Refresh to try again." : "Add your products, services and state to your profile so BECCI can match tenders to you."}</span></span>
            <Icon name="chevron-right" size={18} className="shrink-0 text-text-secondary" />
          </Link>
        )}
      </section>

      {/* 2. Biz Connect: the signature network, given its own band. */}
      {!isOff("/biz-connect") && (
        <Link href="/biz-connect" className="app-press app-hero flex flex-col gap-5 rounded-[20px] p-6" data-discover-bizconnect>
          <span className="flex items-center justify-between gap-3">
            <span className="t-overline text-signature-gold">Biz Connect</span>
            <span className="t-label-s rounded-full bg-text-on-inverse/10 px-2.5 py-1 text-text-on-inverse">{chapters} active chapter{chapters === 1 ? "" : "s"}</span>
          </span>
          <span className="flex flex-col gap-2">
            <span className="font-[family-name:var(--font-serif4)] text-[26px] font-semibold leading-[32px] text-text-on-inverse">Do business with members you meet every month</span>
            <span className="t-body-m text-text-on-inverse-muted">Chapters, referrals, requirements and 1:1 meetings with business owners near you.</span>
          </span>
          <span className="t-label-m inline-flex min-h-12 w-fit items-center gap-2 rounded-full bg-signature-gold px-5 text-bg-inverse">Explore Biz Connect<Icon name="arrow-right" size={16} /></span>
        </Link>
      )}

      {/* 3. Tenders closing soonest. */}
      {closing.length > 0 && (
        <section aria-labelledby="closing" className="flex flex-col gap-3" data-discover-closing>
          <Head id="closing" title="Tenders closing soon" line="Confirm eligibility on the official source before you apply." href="/discover?tab=tenders" />
          <Rail label="Tenders closing soon">{closing.map((r, i) => <OppCard key={r.id} o={opp(r)} today={today} from="discover" i={i} />)}</Rail>
        </section>
      )}

      {/* 4. Government schemes, newest first. */}
      {schemes.length > 0 && (
        <section aria-labelledby="schemes" className="flex flex-col gap-3" data-discover-schemes>
          <Head id="schemes" title="Government schemes" line={`${n("scheme")} open, newest first. Check who each scheme is for on its page.`} href="/discover?tab=schemes" />
          <ul role="list" className="flex flex-col overflow-hidden rounded-[16px] border border-border-subtle bg-bg-surface">
            {schemes.slice(0, 4).map((r, i) => (
              <li key={r.id} className={cx(i > 0 && "border-t border-border-subtle")}>
                <Link href={`/discover/${r.id}?from=discover`} className="app-press flex min-h-[76px] items-center gap-3 px-4 py-3" data-opp="scheme">
                  <span className="flex min-w-0 flex-1 flex-col"><span className="t-body-m-strong line-clamp-2 text-text-primary">{displayTitle(r.title, r.department, r.authority)}</span><span className="t-body-s truncate text-text-secondary">{r.authority || r.department || r.source}</span></span>
                  <Icon name="chevron-right" size={18} className="shrink-0 text-text-tertiary" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 5. Grow with members. */}
      <section aria-labelledby="grow" className="flex flex-col gap-3" data-discover-grow>
        <Head id="grow" title="Grow with members" line="Leads, needs and joint work inside BECCI" />
        <div className="grid grid-cols-2 gap-3">
          {grow.slice(0, 2).map((g) => (
            <Link key={g.href} href={g.href} className="app-press app-lift flex min-h-[112px] flex-col justify-between gap-2 rounded-[16px] bg-bg-accent-soft p-4" data-service={ALL_SERVICES.find((s) => s.href === g.href)?.key}>
              <Icon name={g.icon} size={22} className="text-action-primary" />
              <span className="flex flex-col gap-0.5"><span className="t-body-m-strong text-text-primary">{g.label}</span><span className={cx("t-body-s", g.warn ? "font-medium text-status-warning" : "text-text-secondary")}>{g.line}</span></span>
            </Link>
          ))}
        </div>
        <ul role="list" className="flex flex-col overflow-hidden rounded-[16px] border border-border-subtle bg-bg-surface">
          {grow.slice(2).map((g, i) => (
            <li key={g.href} className={cx(i > 0 && "border-t border-border-subtle")}>
              <Link href={g.href} className="app-press flex min-h-[64px] items-center gap-3 px-4 py-3" data-service={ALL_SERVICES.find((s) => s.href === g.href)?.key}>
                <span className="flex min-w-0 flex-1 flex-col"><span className="t-body-m-strong text-text-primary">{g.label}</span><span className="t-body-s text-text-secondary">{g.line}</span></span>
                <Icon name="chevron-right" size={18} className="shrink-0 text-text-tertiary" />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* 6. Every BECCI service, folded away until asked for. */}
      <details className="group rounded-[16px] border border-border-subtle bg-bg-surface" data-all-services>
        <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 px-5 py-4 [&::-webkit-details-marker]:hidden">
          <Icon name="menu" size={20} className="shrink-0 text-text-accent" />
          <span className="flex min-w-0 flex-1 flex-col"><span className="t-body-m-strong text-text-primary">All services</span><span className="t-body-s text-text-secondary">Search or browse everything BECCI offers members, A to Z</span></span>
          <Icon name="chevron-down" size={20} className="shrink-0 text-text-secondary transition-transform duration-200 group-open:rotate-180" />
        </summary>
        <div className="border-t border-border-subtle px-4 pb-6 pt-5 sm:px-5"><ServiceDirectory categories={categories} /></div>
      </details>

      <p className="t-caption text-text-tertiary">BECCI collects tenders and schemes from official and public sources. Relevance is a guide, not a decision on eligibility. Always confirm on the official source before applying.</p>
    </main>
  );
}
