// Consortium oversight (national; Moderate content capability): every consortium by status, reports first-class.
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { ago } from "@/lib/format";
import { CON_STATUS, CON_TONE, type ConStatus } from "@/lib/consortium";
import { AdminHeader } from "@/design/admin-shell";
import { FilterBar, FilterSearch, QueueTabs, TD, TR, Table } from "@/design/admin-list";
import { EmptyState, StatusPill } from "@/design/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Consortiums" };

const TABS: [string, string, ConStatus[]][] = [
  ["", "Active", ["open", "forming", "formed"]], ["draft", "Drafts", ["draft"]], ["suspended", "Suspended", ["suspended"]],
  ["ended", "Completed or cancelled", ["completed", "cancelled"]], ["reported", "Reported", []],
];

export default async function AdminConsortiums({ searchParams }: { searchParams: Promise<{ q?: string; s?: string }> }) {
  await requireAdmin("moderation", "see");
  const sp = await searchParams;
  const tab = TABS.find(([k]) => k === (sp.q ?? "")) ?? TABS[0];
  const s = (sp.s ?? "").trim().slice(0, 80);
  const reported = await db.moderationCase.findMany({ where: { itemKind: "consortium", source: "reported", status: "open" }, select: { itemRef: true } });
  const search = s ? { OR: [{ name: { contains: s } }, { ref: { contains: s } }] } : {};
  const where = tab[0] === "reported" ? { id: { in: reported.map((r) => r.itemRef) }, ...search } : { status: { in: tab[2] }, ...search };
  const [rows, counts] = await Promise.all([db.consortium.findMany({ where, orderBy: { updatedAt: "desc" }, take: 200 }), db.consortium.groupBy({ by: ["status"], _count: true })]);
  const n = (ss: ConStatus[]) => counts.filter((c) => ss.includes(c.status as ConStatus)).reduce((x, c) => x + c._count, 0);
  const leads = new Map((await db.member.findMany({ where: { id: { in: rows.map((r) => r.leadId) } }, select: { id: true, name: true } })).map((m) => [m.id, m.name]));
  const pc = Object.fromEntries((await db.consortiumMember.groupBy({ by: ["consortiumId"], where: { consortiumId: { in: rows.map((r) => r.id) }, status: "accepted" }, _count: true })).map((g) => [g.consortiumId, g._count]));
  const rep = new Set(reported.map((r) => r.itemRef));
  return (
    <>
      <AdminHeader title="Consortiums" lead="Member-led groups formed to pursue opportunities together. BECCI does not approve them in advance; moderators can suspend one that breaks the rules." />
      <div className="mb-4 flex flex-col gap-4">
        <QueueTabs items={TABS.map(([k, l, ss]) => ({ label: l, href: `/admin/consortiums${k ? `?q=${k}` : ""}`, active: tab[0] === k, count: k === "reported" ? reported.length : n(ss) }))} />
        <FilterBar action="/admin/consortiums" hidden={tab[0] ? { q: tab[0] } : undefined}><FilterSearch name="s" value={s} placeholder="Name or reference" /></FilterBar>
      </div>
      {rows.length ? (
        <Table head={["Reference", "Consortium", "Lead", "Participants", "Visibility", "Status", "Updated"]} min={860}>
          {rows.map((c) => (
            <tr key={c.id} className={TR} data-con-row={c.ref}>
              <td className={TD}><Link href={`/admin/consortiums/${c.id}`} className="t-label-m tabular-nums text-text-accent hover:underline">{c.ref}</Link></td>
              <td className={TD}>{c.name}{rep.has(c.id) && <span className="ml-2"><StatusPill tone="error">Reported</StatusPill></span>}</td>
              <td className={TD}>{leads.get(c.leadId) ?? "—"}</td>
              <td className={TD + " tabular-nums"}>{pc[c.id] ?? 0}</td>
              <td className={TD}>{c.visibility === "open" ? "Members" : "Invitation only"}</td>
              <td className={TD}><StatusPill tone={CON_TONE[c.status as ConStatus]}>{CON_STATUS[c.status as ConStatus]}</StatusPill></td>
              <td className={TD + " whitespace-nowrap"}>{ago(c.updatedAt)}</td>
            </tr>))}
        </Table>
      ) : <EmptyState icon="users" title="No consortiums here">{tab[0] === "reported" ? "No open member reports." : "Consortiums appear here as members create them."}</EmptyState>}
    </>
  );
}
