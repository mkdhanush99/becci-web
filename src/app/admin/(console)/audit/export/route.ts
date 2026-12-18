// Figma U6 "Export (audited)" — the export itself is written to the audit log.
import { audit, requireAdmin } from "@/lib/auth";
import { auditRows } from "@/lib/audit-view";

const csv = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`;

export async function GET(req: Request) {
  const a = await requireAdmin("audit", "act", { scoped: true });
  const p = new URL(req.url).searchParams;
  const rows = await auditRows(a, { range: p.get("range") ?? "7d", actor: p.get("actor") ?? "", action: p.get("action") ?? "", member: p.get("member") ?? "" }, 5000);
  const lines = [["Time", "Actor", "Action", "Target", "Reason / change"].map(csv).join(","), ...rows.map((r) => [r.at.toISOString(), r.actor, r.action, r.target, r.reason].map(csv).join(","))];
  await audit(a.id, "audit:export", `${rows.length} entries`, `filters: ${p.toString() || "none"}`);
  return new Response(lines.join("\n"), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="becci-audit-${new Date().toISOString().slice(0, 10)}.csv"` } });
}
