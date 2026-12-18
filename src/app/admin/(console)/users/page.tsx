// Figma U7 · Admin users and role permissions — Desktop 1440 (24:594)
import { db } from "@/lib/db";
import { requireAdmin, roleOf } from "@/lib/auth";
import { ADMIN_ROLES, canAct, matrix, matrixCell } from "@/lib/admin-roles";
import { ago } from "@/lib/member-view";
import { AdminHeader, LargeScreenOnly } from "@/design/admin-shell";
import { AdminRowActions, InviteAdmin, ScopeForm, StaffLogin } from "./UsersClient";
import { describeScope, scopeOf } from "@/lib/jurisdiction";
import { isScopedRole } from "@/lib/admin-roles";

export const metadata = { title: "Admin users" };

export default async function AdminUsers() {
  const a = await requireAdmin("admins", "see");
  const manage = canAct(a.adminRole, "admins");
  const admins = await db.member.findMany({ where: { role: "admin" }, orderBy: [{ adminActive: "desc" }, { createdAt: "asc" }], include: { sessions: { orderBy: { lastSeen: "desc" }, take: 1, select: { lastSeen: true } } } });
  const roles = { ...ADMIN_ROLES } as Record<string, string>;
  const m = matrix();
  return (
    <LargeScreenOnly>
      <AdminHeader title="Admin users and roles" lead="Access is by role and purpose. MFA is required for every admin." actions={manage && <InviteAdmin roles={roles} />} />
      <div className="overflow-x-auto rounded-ds-md border border-border-default bg-bg-surface">
        <table className="t-body-m w-full min-w-[860px]">
          <thead className="t-label-s bg-bg-subtle text-left text-text-secondary"><tr>{["Admin", "Role", "MFA", "Last active", "Status", ""].map((h, i) => <th key={i} className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
          <tbody>{admins.map((x) => (
            <tr key={x.id} className="border-t border-border-subtle">
              <td className="px-4 py-3">{x.name}{x.id === a.id && <span className="t-caption ml-2 text-text-secondary">(you)</span>}
                <span className="t-caption block text-text-secondary">{x.loginId ? `Staff ID: ${x.loginId}` : "Signs in with mobile number"}</span>
                {manage && x.id !== a.id && !["super_admin", ""].includes(x.adminRole) && <StaffLogin id={x.id} loginId={x.loginId ?? ""} />}</td>
              <td className="px-4 py-3">{ADMIN_ROLES[roleOf(x)]}{isScopedRole(roleOf(x)) && <span className="t-caption block text-text-secondary" data-scope-of={x.id}>{describeScope(scopeOf({ ...x, adminRole: roleOf(x) }))}</span>}{manage && x.id !== a.id && isScopedRole(roleOf(x)) && <ScopeForm id={x.id} role={roleOf(x)} current={(JSON.parse((roleOf(x) === "state_admin" ? x.adminStates : x.adminDistricts) || "[]") as string[]).join(", ")} />}</td>
              <td className="px-4 py-3">{x.mfaAt ? "On" : "Not set up"}</td>
              <td className="px-4 py-3">{x.sessions[0] ? ago(x.sessions[0].lastSeen) : "Never"}</td>
              <td className="px-4 py-3">{x.adminActive ? "Active" : "Deactivated"}</td>
              <td className="px-4 py-3 text-right">{manage && x.id !== a.id && <AdminRowActions id={x.id} role={roleOf(x)} active={x.adminActive} roles={roles} />}</td>
            </tr>))}</tbody>
        </table>
      </div>
      <h2 className="t-h3 mb-4 mt-8 text-text-primary">Permission matrix (proposed — awaiting BECCI Q15)</h2>
      <div className="overflow-x-auto rounded-ds-md border border-border-default bg-bg-surface">
        <table className="t-body-m w-full min-w-[860px]">
          <thead className="t-label-s bg-bg-subtle text-left text-text-secondary"><tr><th className="px-4 py-3 font-medium">Capability</th>{Object.values(ADMIN_ROLES).map((r) => <th key={r} className="px-4 py-3 font-medium">{r}</th>)}</tr></thead>
          <tbody>{m.map((row) => (
            <tr key={row.key} className="border-t border-border-subtle"><td className="px-4 py-3">{row.label}</td>{row.cells.map((c, i) => <td key={i} className="px-4 py-3 text-text-secondary">{matrixCell(c)}</td>)}</tr>))}</tbody>
        </table>
      </div>
      <p className="t-caption mt-3 text-text-secondary">This matrix is enforced on the server for every admin page and action. Membership operations pages (applications, programmes) are limited to Super admin and Membership officer. State and district administrators see only members, applications and community verification requests in their jurisdiction; every other area is closed to them.</p>
    </LargeScreenOnly>
  );
}
