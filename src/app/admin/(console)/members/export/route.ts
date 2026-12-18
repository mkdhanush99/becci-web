// Figma U2 "Export (audited)" — CSV of the member list as shown. No contact data, DOB, address or community.
import { audit, requireAdmin } from "@/lib/auth";
import { adminMembers } from "@/lib/admin-data";

const csv = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`;

export async function GET(req: Request) {
  const a = await requireAdmin("members.view", "act", { scoped: true });
  const p = new URL(req.url).searchParams;
  const rows = (await adminMembers(a.scope)).filter((r) => (!p.get("state") || r.state === p.get("state")) && (!p.get("role") || r.primaryRole === p.get("role")));
  const head = ["Registration ID", "Name", "Primary role", "State", "District", "Businesses", "Completion %", "Account", "Membership", "Registered"];
  const lines = [head.map(csv).join(","), ...rows.map((r) => [r.regId, r.name, r.primaryRole, r.state, r.district, r.businesses, r.completion, r.account, r.membership.label, r.createdAt.toISOString().slice(0, 10)].map(csv).join(","))];
  await audit(a.id, "members:export", `${rows.length} rows`, `filters: ${p.toString() || "none"}${a.scope.national ? "" : " · jurisdiction-limited"}`);
  return new Response(lines.join("\n"), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="becci-members-${new Date().toISOString().slice(0, 10)}.csv"` } });
}
