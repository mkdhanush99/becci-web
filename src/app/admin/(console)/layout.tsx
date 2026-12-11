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
const CONSOLE = ["/admin/members", "/admin/moderation", "/admin/master-data", "/admin/audit", "/admin/users", "/admin/enquiries", "/admin/castes", "/admin/categories", "/admin/communications", "/admin/monitoring", "/admin/exchange", "/admin/consortiums", "/admin/business-impact"];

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
  const groups: AdminNavGroup[] = !national ? [
    { items: [item("Dashboard", "/admin", "dashboard"), item("Members", "/admin/members", "users", "members.view"), item("Audit log", "/admin/audit", "history", "audit")] },
    { section: `Jurisdiction · ${describeScope(a.scope)}`, items: [
      item("Applications", "/admin/applications", "file-text"), item("Community verification", "/admin/community-verify", "users"), item("State dashboard", "/admin/states", "map-pin"),
    ] },
  ] : [
    { items: [
      item("Dashboard", "/admin", "dashboard"),
      item("Members", "/admin/members", "users", "members.view"),
      item("Moderation", "/admin/moderation", "flag", "moderation"),
      item("Master data", "/admin/master-data", "database", "masterdata"),
      item("Audit log", "/admin/audit", "history", "audit"),
      item("Admin users", "/admin/users", "shield", "admins"),
      item("Enquiry oversight", "/admin/enquiries", "message", "enquiries"),
      item("Communications", "/admin/communications", "mail", "admins"),
      item("Monitoring", "/admin/monitoring", "alert-circle", "system"),
    ] },
    ...(ops ? [
      { section: "Membership operations", items: [
        item("Applications", "/admin/applications", "file-text"), item("Verification", "/admin/verify", "check-circle"), item("Community verification", "/admin/community-verify", "users"),
        item("Requests", "/admin/requests", "refresh"), item("Support", "/admin/support", "message"),
        item("Categories & access", "/admin/categories", "sliders"), item("Fee waiver", "/admin/fee-waiver", "award"), item("Communities", "/admin/castes", "users"),
      ] },
      { section: "Programmes", items: [
        item("Schemes", "/admin/schemes", "award"), item("Opportunities", "/admin/opportunities", "briefcase"), item("Opportunity Exchange", "/admin/exchange", "search", "moderation"), item("Consortiums", "/admin/consortiums", "users", "moderation"), item("Business impact", "/admin/business-impact", "award", "operations"),
        item("Marketplace", "/admin/marketplace", "package"), item("Networking", "/admin/networking", "users"),
        item("Chapters", "/admin/chapters", "map-pin"), item("Meetings", "/admin/meetings", "calendar"), item("Visitors", "/admin/visitors", "user"),
        item("Referrals", "/admin/referrals", "star"), item("Exchange & partners", "/admin/partnerships", "link"), item("Financial Services", "/admin/financial-services", "briefcase"),
        item("Analytics", "/admin/analytics", "dashboard"), item("State dashboard", "/admin/states", "map-pin"), item("Reports", "/admin/reports", "download"), item("Content", "/admin/content", "file-text"),
      ] },
    ] : []),
  ];
  return <AdminShell groups={groups} name={a.name} role={ADMIN_ROLES[a.adminRole]} signOut={adminSignOut}>{unknownPath ? <p className="t-body-m">This page is not available to your role.</p> : children}</AdminShell>;
}
