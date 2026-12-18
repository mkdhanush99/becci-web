// Admin console layout — Figma 13 · Administration. Every page/action also checks its own capability server-side.
import type { Viewport } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireAnyAdmin } from "@/lib/auth";
import { ADMIN_ROLES, canSee, type Capability } from "@/lib/admin-roles";
import { describeScope } from "@/lib/jurisdiction";
import { AdminShell, type AdminNavGroup } from "@/design/admin-shell";
import { adminSignOut } from "../sign-in/actions";

// U1–U7 pages check their own capability; everything else is a membership-operations page.
const CONSOLE = ["/admin/configuration", "/admin/members", "/admin/moderation", "/admin/master-data", "/admin/audit", "/admin/users", "/admin/enquiries", "/admin/castes", "/admin/categories", "/admin/communications", "/admin/monitoring", "/admin/exchange", "/admin/consortiums", "/admin/business-impact", "/admin/engine"];

// State and district administrators may open only these areas; each one filters or checks every record by jurisdiction.
const SCOPED = ["/admin/members", "/admin/applications", "/admin/m", "/admin/community-verify", "/admin/audit", "/admin/states", "/admin/business-impact"];

// Admin console bar is navy on phones; the browser status bar matches it.
export const viewport: Viewport = { themeColor: "#081A30" };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const a = await requireAnyAdmin();
  const path = (await headers()).get("x-pathname") ?? "";
  const legacy = path !== "/admin" && path.startsWith("/admin") && !CONSOLE.some((p) => path === p || path.startsWith(`${p}/`));
  if (legacy && !canSee(a.adminRole, "operations")) redirect("/admin?denied=1");
  const national = a.scope.national;
  if (!national && path !== "/admin" && path.startsWith("/admin") && !SCOPED.some((p) => path === p || path.startsWith(`${p}/`))) redirect("/admin?denied=1");
  const unknownPath = !national && !path; // fail closed without a redirect loop if the path header is ever missing
  const item = (label: string, href: string, icon: AdminNavGroup["items"][number]["icon"], cap?: Capability) => ({ label, href, icon, locked: (cap ? !canSee(a.adminRole, cap) : false) || (!national && href !== "/admin" && !SCOPED.some((p) => href === p || href.startsWith(`${p}/`))) });
  const ops = canSee(a.adminRole, "operations");
  // Grouped by the job: people, growth programmes, chapters, service desk, reports, system.
  // Every page that was in the menu is still here. Operations-only pages stay hidden from roles without operations.
  type Row = ReturnType<typeof item> & { opsOnly?: boolean };
  const o = (r: ReturnType<typeof item>): Row => ({ ...r, opsOnly: true });
  const groups: AdminNavGroup[] = (!national ? [
    { items: [item("Dashboard", "/admin", "dashboard")] },
    { section: `Jurisdiction · ${describeScope(a.scope)}`, items: [
      item("Members", "/admin/members", "users", "members.view"), item("Applications", "/admin/applications", "file-text"),
      item("Community verification", "/admin/community-verify", "users"), item("Business impact", "/admin/business-impact", "award", "operations"),
    ] },
    { section: "Reports", items: [item("State dashboard", "/admin/states", "map-pin"), item("Audit log", "/admin/audit", "history", "audit")] },
  ] as { section?: string; items: Row[] }[] : [
    { items: [item("Dashboard", "/admin", "dashboard")] },
    { section: "Members", items: [
      item("Members", "/admin/members", "users", "members.view"), o(item("Applications", "/admin/applications", "file-text")), o(item("Verification", "/admin/verify", "check-circle")),
      o(item("Community verification", "/admin/community-verify", "users")), o(item("Requests", "/admin/requests", "refresh")), o(item("Fee waiver", "/admin/fee-waiver", "award")), o(item("Biz Connect", "/admin/biz-connect", "briefcase")), o(item("Membership development", "/admin/membership-development", "phone")), o(item("Certificates", "/admin/certificates", "file-text")),
      o(item("Categories & access", "/admin/categories", "sliders")), o(item("Communities", "/admin/castes", "users")),
    ] },
    { section: "Growth programmes", items: [
      item("Opportunity Exchange", "/admin/exchange", "search", "moderation"), item("Consortiums", "/admin/consortiums", "users", "moderation"), item("Business impact", "/admin/business-impact", "award", "operations"),
      o(item("Referrals", "/admin/referrals", "star")), o(item("Exchange & partners", "/admin/partnerships", "link")), o(item("Opportunities", "/admin/opportunities", "briefcase")),
      item("BECCI Engine", "/admin/engine", "database", "masterdata"), o(item("Schemes", "/admin/schemes", "award")), o(item("Marketplace", "/admin/marketplace", "package")), o(item("Networking", "/admin/networking", "users")), o(item("Financial Services", "/admin/financial-services", "briefcase")),
    ] },
    { section: "Chapters & events", items: [o(item("Chapters", "/admin/chapters", "map-pin")), o(item("Meetings", "/admin/meetings", "calendar")), o(item("Visitors", "/admin/visitors", "user"))] },
    { section: "Service desk", items: [
      o(item("Support", "/admin/support", "message")), item("Enquiry oversight", "/admin/enquiries", "message", "enquiries"), item("Moderation", "/admin/moderation", "flag", "moderation"),
      item("Communications", "/admin/communications", "mail", "admins"), o(item("Content", "/admin/content", "file-text")),
    ] },
    { section: "Reports", items: [o(item("State dashboard", "/admin/states", "map-pin")), o(item("Analytics", "/admin/analytics", "dashboard")), o(item("Reports", "/admin/reports", "download"))] },
    { section: "System", items: [
      item("Admin users", "/admin/users", "shield", "admins"), item("Audit log", "/admin/audit", "history", "audit"), item("Monitoring", "/admin/monitoring", "alert-circle", "system"), item("Master data", "/admin/master-data", "database", "masterdata"), item("System configuration", "/admin/configuration", "eye", "config"),
    ] },
  ] as { section?: string; items: Row[] }[]).map((g) => ({ ...g, items: g.items.filter((r) => ops || !r.opsOnly).map((r) => { const { opsOnly, ...rest } = r; void opsOnly; return rest; }) })).filter((g) => g.items.length > 0);
  return <AdminShell groups={groups} name={a.name} role={ADMIN_ROLES[a.adminRole]} signOut={adminSignOut}>{unknownPath ? <p className="t-body-m">This page is not available to your role.</p> : children}</AdminShell>;
}
