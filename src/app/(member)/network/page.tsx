// Network tab: people and conversations. Existing services only (TAB_SECTIONS.network), with real counts that need
// the member: unread messages, new Passport enquiries, connection and meeting requests.
import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { unreadTotal } from "@/lib/dm";
import { getOff } from "@/lib/visibility-server";
import { linkOff } from "@/lib/visibility";
import { tabSections } from "@/lib/services";
import { AppHero, CountNote, TabHub } from "@/design/app";
import { Icon } from "@/design/ui";

export const metadata: Metadata = { title: "Network" };
export const dynamic = "force-dynamic";

export default async function NetworkTab() {
  const m = await requireMember();
  const off = await getOff();
  const isOff = (h: string) => linkOff(h, off);
  const now = new Date();
  const [unread, enquiries, requests, meetAsk] = await Promise.all([
    unreadTotal(m.id).catch(() => 0),
    db.passportEnquiry.count({ where: { toId: m.id, status: "new" } }).catch(() => 0),
    db.contactRequest.count({ where: { toId: m.id, status: "pending", expiresAt: { gt: now } } }).catch(() => 0),
    db.meeting.count({ where: { status: "requested", awaitingId: m.id } }).catch(() => 0),
  ]);
  const sections = tabSections("network", isOff);
  const waiting = unread + enquiries + requests + meetAsk;
  return (
    <main className="mx-auto flex w-full max-w-[1200px] flex-col gap-8 px-4 pb-16 pt-4 sm:px-6 lg:px-8 lg:pt-8" data-network-tab>
      <AppHero kicker="Network" title="Your BECCI network" line={waiting ? `${waiting} thing${waiting === 1 ? "" : "s"} waiting for you below.` : "Message members, meet one to one, and grow your connections."}>
        <div className="flex flex-wrap gap-2">
          {!isOff("/community") && <Link href="/community" className="app-press t-label-m inline-flex min-h-12 items-center gap-2 rounded-full bg-signature-gold px-5 text-bg-inverse"><Icon name="search" size={18} />Find members</Link>}
          {!isOff("/meetings") && <Link href="/meetings" className="app-press t-label-m inline-flex min-h-12 items-center gap-2 rounded-full bg-text-on-inverse/10 px-5 text-text-on-inverse hover:bg-text-on-inverse/15"><Icon name="calendar" size={18} className="text-signature-gold" />Request a 1:1</Link>}
        </div>
      </AppHero>
      <TabHub sections={sections} counts={{
        messages: <CountNote n={unread} word="unread" inverse />,
        enquiries: <CountNote n={enquiries} word="new" />,
        connections: <CountNote n={requests} word={`request${requests === 1 ? "" : "s"}`} />,
        meetings: <CountNote n={meetAsk} word={`to answer`} />,
      }} />
    </main>
  );
}
