import { db } from "@/lib/db";
import { classification } from "@/lib/org";

export async function GET(req: Request) {
  const u = new URL(req.url);
  const state = u.searchParams.get("state") || "";
  const q = (u.searchParams.get("q") || "").trim();
  const all = u.searchParams.get("all") === "1"; // the full list for one state, for the community drop-down
  if (!all && q.length < 3) return Response.json([]);
  if (all && !["TG", "AP"].includes(state)) return Response.json([]);
  const rows = await db.community.findMany({ where: { state, active: true }, orderBy: { name: "asc" } });
  if (all) return Response.json(rows.map((r) => ({ id: r.id, name: r.name, aliases: r.aliases, badge: classification(r) })));
  const ql = q.toLowerCase();
  return Response.json(rows
    .filter((r) => `${r.name} ${r.aliases}`.toLowerCase().includes(ql))
    .slice(0, 20)
    .map((r) => ({ id: r.id, name: r.name, badge: classification(r) })));
}
