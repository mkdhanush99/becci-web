// Chapters (admin): every chapter with members, requests and meetings; create new ones.
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { canAct } from "@/lib/admin-roles";
import { adminOverview, LEVELS } from "@/lib/chapters";
import { db } from "@/lib/db";
import { AdminHeader } from "@/design/admin-shell";
import { TD, TR, Table } from "@/design/admin-list";
import { EmptyState, KpiRow, StatusPill } from "@/design/ui";
import { ChapterForm } from "./ChapterForms";

export const dynamic = "force-dynamic";
export const metadata = { title: "Chapters" };

export default async function AdminChapters() {
  const a = await requireAdmin("operations", "see");
  const { rows, pending } = await adminOverview();
  const parents = await db.chapter.findMany({ where: { status: { not: "closed" } }, select: { id: true, name: true, state: true }, orderBy: { name: "asc" } });
  return (
    <>
      <AdminHeader title="Chapters" lead="Create State, District and City chapters, appoint office-bearers and follow membership. Office-bearers approve join requests and post announcements to their chapter." />
      <KpiRow className="mb-6" items={[
        { label: "Chapters", value: rows.filter((r) => r.status !== "closed").length },
        { label: "Members in chapters", value: rows.reduce((n, r) => n + r.members, 0) },
        { label: "Join requests waiting", value: pending },
      ]} />
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_440px]">
        <section aria-label="All chapters" className="min-w-0">
          {rows.length ? (
            <Table head={["Chapter", "Level", "Members", "Requests", "President", "Status"]} min={760}>
              {rows.map((r) => (
                <tr key={r.id} className={TR}>
                  <td className={TD}><Link href={`/admin/chapters/${r.id}`} className="t-label-m text-text-accent hover:underline">{r.name}</Link><p className="t-caption text-text-secondary">{[r.city, r.district, r.state].filter(Boolean).join(", ")}</p></td>
                  <td className={TD}>{LEVELS[r.level as keyof typeof LEVELS] ?? r.level}</td>
                  <td className={TD + " tabular-nums"}>{r.members}</td>
                  <td className={TD + " tabular-nums"}>{r.pending ? <StatusPill tone="warning">{r.pending}</StatusPill> : "—"}</td>
                  <td className={TD}>{r.president ?? <span className="text-text-tertiary">Not appointed</span>}</td>
                  <td className={TD}><StatusPill tone={r.status === "active" ? "success" : r.status === "forming" ? "warning" : "neutral"}>{r.status === "active" ? "Active" : r.status === "forming" ? "Forming" : "Closed"}</StatusPill></td>
                </tr>
              ))}
            </Table>
          ) : <EmptyState icon="map-pin" title="No chapters yet">Create the first chapter. Members see it straight away on their Chapters page.</EmptyState>}
        </section>
        {canAct(a.adminRole, "operations") && <ChapterForm parents={parents} />}
      </div>
    </>
  );
}
