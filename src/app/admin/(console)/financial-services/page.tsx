// Financial Services (admin): choose which IndiaSales storefront categories members see, see member interest
// per category, and open BECCI's IndiaSales dashboard for leads and sales.
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { DEFAULT_FINANCE, FINANCE_CATEGORIES, storefront } from "@/lib/gromo";
import { AdminHeader } from "@/design/admin-shell";
import { TD, TR, Table } from "@/design/admin-list";
import { Alert, Button, StatusPill } from "@/design/ui";
import { saveFinanceCategories } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Financial Services" };

export default async function AdminFinancialServices({ searchParams }: { searchParams: Promise<{ saved?: string; e?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const sf = storefront();
  const since = new Date(Date.now() - 30 * 86400_000);
  const [rows, clicks] = await Promise.all([
    db.financeCategory.findMany(),
    db.auditLog.groupBy({ by: ["target", "actorId"], where: { action: "finance.apply", at: { gte: since } } }),
  ]);
  const saved = new Map(rows.map((r) => [r.slug, r]));
  const count = new Map<string, number>();
  for (const c of clicks) count.set(c.target, (count.get(c.target) ?? 0) + 1); // distinct members per category
  const list = FINANCE_CATEGORIES.map((c, i) => {
    const r = saved.get(c.slug);
    return { ...c, enabled: r ? r.enabled : !rows.length && DEFAULT_FINANCE.includes(c.slug), sort: r?.sort ?? i + 1, clicks: count.get(c.slug) ?? 0 };
  }).sort((a, b) => a.sort - b.sort);

  return (
    <>
      <AdminHeader title="Financial Services"
        lead="Members apply as customers on BECCI’s IndiaSales storefront (GroMo). Choose the categories members see; leads and sales are tracked in BECCI’s IndiaSales dashboard."
        actions={<form method="post" action="/admin/financial-services/open" target="_blank"><Button type="submit" variant="secondary" icon="arrow-right">Open IndiaSales dashboard</Button></form>} />
      <div className="mb-6 flex flex-col gap-3">
        {sp.saved === "1" && <Alert tone="success" title="Saved">Members now see the categories switched on below.</Alert>}
        {sp.e === "unconfigured" && <Alert tone="warning" title="IndiaSales isn’t set up">The GroMo settings are missing on this server.</Alert>}
        {sp.e === "provider" && <Alert tone="error" title="IndiaSales didn’t respond">Try again in a few minutes.</Alert>}
        {!sf && <Alert tone="warning" title="Storefront not set up">Members see “Not available yet” until the storefront address is added to the server settings.</Alert>}
        {sf?.env === "staging" && <StatusPill tone="warning" className="w-fit">Test environment</StatusPill>}
      </div>
      <form action={saveFinanceCategories} className="flex flex-col gap-4">
        <Table head={["Show to members", "Category", "Order", "Members who opened it (30 days)"]} min={640}>
          {list.map((c) => (
            <tr key={c.slug} className={TR}>
              <td className={TD}><input type="checkbox" name={`on_${c.slug}`} defaultChecked={c.enabled} aria-label={`Show ${c.label}`} className="size-5 accent-[var(--color-action-primary)]" /></td>
              <td className={TD}><span className="font-medium text-text-primary">{c.label}</span><span className="t-body-s block text-text-tertiary">{c.blurb}</span></td>
              <td className={TD}><input type="number" name={`sort_${c.slug}`} defaultValue={c.sort} min={1} max={99} aria-label={`Order of ${c.label}`} className="w-20 rounded-ds-sm border border-border-default bg-bg-surface px-2 py-1.5" /></td>
              <td className={TD}>{c.clicks}</td>
            </tr>
          ))}
        </Table>
        <Button type="submit" className="w-fit">Save</Button>
      </form>
    </>
  );
}
