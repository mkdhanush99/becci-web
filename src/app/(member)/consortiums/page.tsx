// BECCI Consortium Builder (/consortiums): open proposals from other members, my consortiums, my invitations.
import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { people } from "@/lib/people";
import { mayAct } from "@/lib/growth-policy";
import { CON_STATUS, CON_TONE, PART_STATUS, parseCaps, type ConStatus, type PartStatus } from "@/lib/consortium";
import { PageHead, type Tab } from "@/design/page-head";
import { FilterBar, FilterSearch } from "@/design/admin-list";
import { Alert, ButtonLink, Card, EmptyState, StatusPill, TrustNote } from "@/design/ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Consortiums" };

export default async function ConsortiumsPage({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string }> }) {
  const me = await requireMember();
  const sp = await searchParams;
  const tab = (["mine", "invitations"] as const).find((t) => t === sp.tab) ?? "open";
  const active = mayAct(me);
  const q = (sp.q ?? "").trim().slice(0, 80);
  const myParts = await db.consortiumMember.findMany({ where: { memberId: me.id } });
  const partBy = new Map(myParts.map((p) => [p.consortiumId, p]));
  const invited = myParts.filter((p) => p.status === "invited").map((p) => p.consortiumId);
  const mine = myParts.filter((p) => ["accepted", "requested"].includes(p.status)).map((p) => p.consortiumId);
  const where = tab === "open"
    ? { visibility: "open", status: { in: ["open", "forming"] }, leadId: { not: me.id }, ...(q && { OR: [{ name: { contains: q } }, { purpose: { contains: q } }, { capabilities: { contains: q } }, { coverage: { contains: q } }] }) }
    : tab === "mine" ? { OR: [{ leadId: me.id }, { id: { in: mine } }] } : { id: { in: invited } };
  const rows = active || tab !== "open" ? await db.consortium.findMany({ where, orderBy: { updatedAt: "desc" }, take: 60 }) : [];
  const counts = Object.fromEntries((await db.consortiumMember.groupBy({ by: ["consortiumId"], where: { consortiumId: { in: rows.map((r) => r.id) }, status: "accepted" }, _count: true })).map((g) => [g.consortiumId, g._count]));
  const who = await people(rows.map((r) => r.leadId));
  const tabs: Tab[] = [
    { key: "open", label: "Open proposals", href: "/consortiums", icon: "users" },
    { key: "mine", label: "My consortiums", href: "/consortiums?tab=mine", icon: "briefcase", count: myParts.filter((p) => ["accepted", "requested"].includes(p.status)).length },
    { key: "invitations", label: "Invitations", href: "/consortiums?tab=invitations", icon: "mail", count: invited.length },
  ];
  return (
    <main className="flex w-full min-w-0 max-w-[1200px] flex-col gap-8 px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8" data-consortiums={tab}>
      <PageHead crumbs={[{ label: "Grow your business" }, { label: "Consortiums" }]} title="Consortium Builder"
        description="Team up with other BECCI members to pursue business that is too large for one company: bulk orders, tenders, regional distribution, shared production."
        actions={active ? <ButtonLink href="/consortiums/new" iconLeft="plus">Propose a consortium</ButtonLink> : undefined} tabs={tabs} active={tab} />
      {!active && <Alert tone="info" title="Active members only">Consortiums are open to active BECCI members. You can still answer invitations you have received once your membership is active.</Alert>}
      {tab === "open" && active && <FilterBar action="/consortiums"><FilterSearch value={q} placeholder="Search purpose, capability or area" label="Search consortiums" /></FilterBar>}
      {rows.length === 0 ? (
        <Card className="p-2">{tab === "open" ? <EmptyState icon="users" title={q ? "No proposals match" : "No open consortium proposals"} action={active ? <ButtonLink href="/consortiums/new" variant="secondary">Propose one</ButtonLink> : undefined}>{q ? "Try another word." : "Open proposals from other members appear here."}</EmptyState>
          : tab === "mine" ? <EmptyState icon="briefcase" title="You are not part of a consortium yet">Propose one, or ask to join an open proposal.</EmptyState>
          : <EmptyState icon="mail" title="No invitations">When a member invites you to a consortium, it appears here.</EmptyState>}</Card>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2" data-con-list>
          {rows.map((c) => { const p = partBy.get(c.id); const caps = parseCaps(c.capabilities); return (
            <li key={c.id}>
              <Link href={`/consortiums/${c.id}`} className="card-ds ds-motion group flex h-full flex-col gap-3 rounded-ds-lg border border-border-default bg-bg-surface p-5 hover:-translate-y-0.5 hover:border-border-strong" data-con={c.ref}>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill tone={CON_TONE[c.status as ConStatus]}>{CON_STATUS[c.status as ConStatus]}</StatusPill>
                  {p && c.leadId !== me.id && <span className="t-caption text-text-secondary">You: {PART_STATUS[p.status as PartStatus]}</span>}
                  {c.leadId === me.id && <span className="t-caption text-text-secondary">You lead this</span>}
                </div>
                <h2 className="t-h4 text-text-primary group-hover:text-text-accent">{c.name}</h2>
                <p className="t-body-s line-clamp-2 text-text-secondary">{c.purpose}</p>
                {caps.length > 0 && <ul className="flex flex-wrap gap-1.5">{caps.slice(0, 4).map((x) => <li key={x} className="t-caption rounded-full border border-border-default px-2.5 py-0.5 text-text-secondary">{x}</li>)}{caps.length > 4 && <li className="t-caption text-text-tertiary">+{caps.length - 4}</li>}</ul>}
                <p className="t-caption mt-auto text-text-secondary">Lead: {who[c.leadId]?.name ?? "BECCI member"} · {counts[c.id] ?? 0} participant{counts[c.id] === 1 ? "" : "s"}{c.coverage ? ` · ${c.coverage}` : ""}</p>
              </Link>
            </li>); })}
        </ul>
      )}
      <TrustNote>Joining a consortium is voluntary and creates no contract, payment or commitment. BECCI does not guarantee consortium performance; participants make their own agreements.</TrustNote>
    </main>
  );
}
