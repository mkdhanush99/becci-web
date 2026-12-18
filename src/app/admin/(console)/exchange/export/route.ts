// CSV of Opportunity Exchange items (metadata only, no member contact details). Moderation access; audited.
import { db } from "@/lib/db";
import { audit, requireAdmin } from "@/lib/auth";
import { OPP_CATEGORIES, OPP_STATUS, SOURCE_LABEL, effectiveStatus } from "@/lib/exchange-opportunity";

const csv = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`;

export async function GET() {
  const a = await requireAdmin("moderation", "see");
  const rows = await db.opportunity.findMany({ orderBy: { createdAt: "asc" } });
  const resp = Object.fromEntries((await db.opportunityResponse.groupBy({ by: ["opportunityId"], where: { status: { not: "withdrawn" } }, _count: true })).map((g) => [g.opportunityId, g._count]));
  const names = new Map((await db.member.findMany({ where: { id: { in: rows.map((r) => r.ownerId) } }, select: { id: true, name: true } })).map((m) => [m.id, m.name]));
  const lines = [["Reference", "Title", "Category", "Owner", "Business", "State", "District", "Industry", "Source", "Status", "Closes", "Responses", "Created", "Published"].map(csv).join(","),
    ...rows.map((o) => [o.ref, o.title, OPP_CATEGORIES[o.category as keyof typeof OPP_CATEGORIES] ?? o.category, names.get(o.ownerId), o.organisation, o.state, o.district, o.industry, SOURCE_LABEL(o), OPP_STATUS[effectiveStatus(o)], o.closesOn, resp[o.id] ?? 0, o.createdAt.toISOString().slice(0, 10), o.publishedAt?.toISOString().slice(0, 10) ?? ""].map(csv).join(","))];
  await audit(a.id, "opportunity:export", `${rows.length} rows`);
  return new Response("﻿" + lines.join("\n"), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="becci-opportunity-exchange-${new Date().toISOString().slice(0, 10)}.csv"`, "cache-control": "private, no-store" } });
}
