import { audit, requireAdmin } from "@/lib/auth";
import { MASTER_LISTS } from "@/lib/master-data";

const csv = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`;

export async function GET(req: Request) {
  const a = await requireAdmin("masterdata", "see");
  const l = MASTER_LISTS.find((x) => x.key === new URL(req.url).searchParams.get("list"));
  if (!l) return new Response("Unknown list", { status: 404 });
  const rows = await l.rows();
  await audit(a.id, "masterdata:export", l.key, `${rows.length} values`);
  return new Response([["Value", "Code", "Detail", "Status"].map(csv).join(","), ...rows.map((r) => [r.value, r.code, r.detail, r.enabled ? "Enabled" : "Disabled"].map(csv).join(","))].join("\n"),
    { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="becci-${l.key}.csv"` } });
}
