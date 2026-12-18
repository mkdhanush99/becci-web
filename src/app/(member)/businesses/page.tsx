// Figma G0 · My businesses (11:9 desktop, 24:3873 mobile sheet).
import { requireMember } from "@/lib/auth";
import { listBusinesses } from "@/lib/business-server";
import { db } from "@/lib/db";
import { bizCompletion, categoryGroup, categoryItem, initials } from "@/lib/business";
import { ButtonLink, Card, EmptyState, Icon, PageHeader } from "@/design/ui";
import Link from "next/link";
import { BusinessCard } from "./BusinessCard";

export const metadata = { title: "My businesses · BECCI Digital Passport" };

export default async function Businesses() {
  const me = await requireMember();
  const all = await listBusinesses(me.id);
  const reg = JSON.parse(me.data || "{}").reg ?? {};
  const counts = await db.catalogueItem.groupBy({ by: ["businessId", "kind"], where: { businessId: { in: all.map((b) => b.id) } }, _count: true });
  const count = (id: string, kind: string) => counts.find((c) => c.businessId === id && c.kind === kind)?._count ?? 0;
  const catLabel = (id: string) => { const p = count(id, "product"), s = count(id, "service"); return p || s ? `Catalogue: ${[p && `${p} item${p === 1 ? "" : "s"}`, s && `${s} service${s === 1 ? "" : "s"}`].filter(Boolean).join(", ")}` : null; };
  const active = all.filter((b) => !b.archivedAt), archived = all.filter((b) => b.archivedAt);
  const card = (b: (typeof all)[number]) => ({
    id: b.id, name: b.name, primary: b.primary, initials: initials(b.name), visibility: b.visibility as "public" | "members", archived: !!b.archivedAt,
    meta: [b.d.categories?.[0] ? categoryGroup(b.d.categories[0]) : null, b.d.constitution?.replace(/ \(.*\)$/, ""), reg.district].filter(Boolean).join(" · "),
    detail: catLabel(b.id) ?? (b.d.categories?.length ? b.d.categories.map(categoryItem).join(", ") : null),
    pct: bizCompletion(b.name, b.d).pct,
  });
  return (
    <main className="flex flex-col gap-6 px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8">
      <PageHeader overline="Businesses" title="My businesses" lead="Each business has its own profile, catalogue and visibility. Your primary business leads your Passport."
        actions={active.length > 0 ? <ButtonLink href="/businesses/new" className="hidden lg:inline-flex">Add a business</ButtonLink> : undefined} />
      {active.length === 0 ? (
        <Card><EmptyState icon="building" title="Add your first business" action={<ButtonLink href="/businesses/new" iconLeft="plus">Add a business</ButtonLink>}>
          For each enterprise you own or co-own. Start with the name — everything else can come later.
        </EmptyState></Card>
      ) : (
        <div className="flex flex-col gap-4">
          {active.map((b) => <BusinessCard key={b.id} b={card(b)} />)}
          <Link href="/businesses/new" className="ds-motion flex items-center gap-4 rounded-ds-lg border border-dashed border-border-strong p-4 hover:bg-bg-subtle md:p-6">
            <Icon name="plus" size={20} className="text-text-accent" />
            <span className="flex flex-col gap-1"><span className="t-body-m-strong text-text-accent">Add another business</span>
              <span className="t-body-s text-text-secondary">For each enterprise you own or co-own. Archive a business any time — nothing is deleted without asking.</span></span>
          </Link>
        </div>
      )}
      {archived.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="t-overline text-text-tertiary">Archived</h2>
          {archived.map((b) => <BusinessCard key={b.id} b={card(b)} />)}
        </section>
      )}
    </main>
  );
}
