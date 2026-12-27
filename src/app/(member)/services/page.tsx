// Services directory (Discover tab): every member service in one place, by category, popular, recently viewed and A to Z.
// Links only to existing routes; services switched off by the Secretariat are left out.
import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { getOff } from "@/lib/visibility-server";
import { linkOff } from "@/lib/visibility";
import { SERVICE_CATEGORIES } from "@/lib/services";
import { curatedFor } from "@/lib/engine/discover";
import { AppHero, CountNote, TabHub } from "@/design/app";
import { db } from "@/lib/db";
import { tabSections } from "@/lib/services";
import { SearchTrigger } from "@/design/services-client";
import { ServiceDirectory } from "@/design/services-client";
import { Icon } from "@/design/ui";

export const metadata: Metadata = { title: "Discover" };
export const dynamic = "force-dynamic";

export default async function ServicesPage() {
  const m = await requireMember();
  const off = await getOff();
  const isOff = (h: string) => linkOff(h, off);
  // Real counts only: open referrals waiting for this member and Engine matches; a failed count shows nothing.
  const [refToAck, matches] = await Promise.all([
    db.referral.count({ where: { toId: m.id, status: "SUBMITTED" } }).catch(() => 0),
    curatedFor(m.id).then((c) => c.items.length).catch(() => 0),
  ]);
  const categories = SERVICE_CATEGORIES.map((c) => ({ ...c, services: c.services.filter((s) => !linkOff(s.href, off)) })).filter((c) => c.services.length);
  return (
    <main className="mx-auto flex w-full max-w-[1200px] flex-col gap-8 px-4 pb-16 pt-4 sm:px-6 lg:px-8 lg:pt-8" data-services-page data-discover-tab>
      <AppHero kicker="Discover" title="Find work, leads and partners" line="Tenders and schemes matched to your business, referrals from members, open requirements and joint bids.">
        <SearchTrigger label="Search members, businesses and services" />
      </AppHero>
      <TabHub sections={tabSections("discover", isOff)} counts={{
        opportunities: <CountNote n={matches} word={`match${matches === 1 ? "" : "es"} for you`} inverse />,
        referrals: <CountNote n={refToAck} word="to acknowledge" />,
      }} />
      <section aria-labelledby="all-services" className="flex flex-col gap-4 border-t border-border-default pt-8">
        <div className="flex flex-col gap-0.5"><h2 id="all-services" className="t-h2 text-text-primary">All services</h2><p className="t-body-s text-text-secondary">Everything BECCI offers members, in one place.</p></div>
        <ServiceDirectory categories={categories} />
      </section>
      <Link href="/support" className="reg-row flex min-h-16 items-center gap-3 rounded-ds-md border border-border-default px-4 py-3" data-help>
        <Icon name="info" size={22} className="shrink-0 text-text-accent" />
        <span className="flex min-w-0 flex-1 flex-col"><span className="t-body-m-strong text-text-primary">Can&rsquo;t find what you need?</span><span className="t-body-s text-text-secondary">Ask the BECCI Secretariat through Support.</span></span>
        <Icon name="arrow-right" size={18} className="shrink-0 text-text-accent" />
      </Link>
    </main>
  );
}
