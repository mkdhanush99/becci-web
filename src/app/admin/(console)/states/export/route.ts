// CSV downloads of the state dashboard (aggregate counts only). Same jurisdiction rules as the page; audited.
import { audit, requireAdmin } from "@/lib/auth";
import { readFilters, reportCsv, stateReport } from "@/lib/state-report";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const a = await requireAdmin("operations", "see", { scoped: true });
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const kind = sp.kind === "districts" || sp.kind === "monthly" ? sp.kind : "states";
  const r = await stateReport(a.scope, readFilters(sp));
  if (kind === "districts" && !r.byDistrict) return new Response("Choose a state first.", { status: 400 });
  await audit(a.id, "states:export", `${kind} ${r.filters.from}..${r.filters.to}`, `state=${r.filters.state || "all"} district=${r.filters.district || "all"} category=${r.filters.category || "all"} role=${r.filters.role || "all"}${a.scope.national ? "" : " · jurisdiction-limited"}`);
  return new Response("﻿" + reportCsv(r, kind), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="becci-${kind}-${r.filters.from}-to-${r.filters.to}.csv"`, "Cache-Control": "private, no-store" } });
}
