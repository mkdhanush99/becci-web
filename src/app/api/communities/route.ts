import { db } from "@/lib/db";
import { classification } from "@/lib/org";

export async function GET(req: Request) {
  const u = new URL(req.url);
  const state = u.searchParams.get("state") || "";
  const q = (u.searchParams.get("q") || "").trim();
  if (q.length < 3) return Response.json([]);
  const rows = await db.community.findMany({ where: { state, active: true }, orderBy: { name: "asc" } });
  const ql = q.toLowerCase();
  return Response.json(rows
    .filter((r) => `${r.name} ${r.aliases}`.toLowerCase().includes(ql))
    .slice(0, 20)
    .map((r) => ({ id: r.id, name: r.name, badge: classification(r) })));
}
