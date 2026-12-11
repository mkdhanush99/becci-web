// CSV of outcomes within the administrator's jurisdiction (no member contact details). Membership operations; audited.
import { db } from "@/lib/db";
import { audit, requireAdmin } from "@/lib/auth";
import { scopedMemberIds } from "@/lib/jurisdiction-server";
import { OUT_SOURCES, OUT_STATUS, OUT_TYPES, type OutStatus } from "@/lib/impact";

const csv = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`;

export async function GET() {
  const a = await requireAdmin("operations", "see", { scoped: true });
  const ids = await scopedMemberIds(a.scope);
  const rows = await db.businessOutcome.findMany({ where: ids ? { memberId: { in: ids } } : {}, orderBy: { createdAt: "asc" } });
  const names = new Map((await db.member.findMany({ where: { id: { in: rows.map((r) => r.memberId) } }, select: { id: true, name: true, memberNo: true } })).map((m) => [m.id, m]));
  const lines = [["Reference", "Member", "Member number", "Type", "Title", "Source", "Outcome date", "State", "District", "Industry", "Status", "Claimed value (self-reported)", "Verified value", "Claimed jobs", "Verified jobs", "Submitted", "Decided"].map(csv).join(","),
    ...rows.map((o) => [o.ref, names.get(o.memberId)?.name, names.get(o.memberId)?.memberNo, OUT_TYPES[o.type as keyof typeof OUT_TYPES], o.title, OUT_SOURCES[o.source as keyof typeof OUT_SOURCES], o.outcomeDate, o.state, o.district, o.industry, OUT_STATUS[o.status as OutStatus],
      o.value, o.status === "verified" ? o.verifiedValue : "", o.jobs, o.status === "verified" ? o.verifiedJobs : "", o.submittedAt?.toISOString().slice(0, 10) ?? "", o.decidedAt?.toISOString().slice(0, 10) ?? ""].map(csv).join(","))];
  await audit(a.id, "outcome:export", `${rows.length} rows`);
  return new Response("﻿" + lines.join("\n"), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="becci-business-impact-${new Date().toISOString().slice(0, 10)}.csv"`, "cache-control": "private, no-store" } });
}
