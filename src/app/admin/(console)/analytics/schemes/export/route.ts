// Scheme performance export (CSV or Excel) for the current filters. Aggregate counts per scheme only — no member data.
// Admin with membership operations access; audited.
import { audit, requireAdmin } from "@/lib/auth";
import { isSortKey, schemeAnalytics, schemeCsv, schemeXls, sortRows } from "@/lib/scheme-analytics";
import { readParams } from "../params";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const a = await requireAdmin("operations", "see");
  const sp = Object.fromEntries(new URL(req.url).searchParams) as Record<string, string>;
  const { range, filters } = readParams(sp);
  const data = await schemeAnalytics(range, filters);
  const rows = sortRows(data.schemes, isSortKey(sp.sort) ? sp.sort : "views", sp.dir === "asc" ? "asc" : "desc", sp.q ?? "");
  const xls = sp.fmt === "xls";
  const name = `becci-scheme-performance-${range.fromDay}-to-${range.toDay}.${xls ? "xls" : "csv"}`;
  await audit(a.id, "analytics.scheme_export", `schemes:${range.fromDay}..${range.toDay}`, xls ? "excel" : "csv");
  return new Response(xls ? schemeXls(rows) : schemeCsv(rows), {
    headers: { "Content-Type": xls ? "application/vnd.ms-excel; charset=utf-8" : "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "no-store" },
  });
}
