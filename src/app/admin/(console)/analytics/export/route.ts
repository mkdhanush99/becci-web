// CSV of the analytics trend series (aggregate counts only). Admin with membership operations access; audited.
import { audit, requireAdmin } from "@/lib/auth";
import { analytics, isPeriod, toCsv } from "@/lib/analytics";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const a = await requireAdmin("operations", "see");
  const p = new URL(req.url).searchParams.get("p");
  const period = isPeriod(p) ? p : "30d";
  const csv = toCsv(await analytics(period));
  await audit(a.id, "analytics.export", `analytics:${period}`);
  return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="becci-analytics-${period}.csv"`, "Cache-Control": "no-store" } });
}
