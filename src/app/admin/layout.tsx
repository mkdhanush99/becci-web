import { requireAdmin } from "@/lib/auth";
import Shell, { type NavLink } from "@/components/Shell";
import { logout } from "../login/actions";

const LINKS: NavLink[] = [
  { label: "Applications", href: "/admin", icon: "apps" }, { label: "Categories & access", href: "/admin/categories", icon: "categories" },
  { label: "Communities", href: "/admin/castes", icon: "castes" }, { label: "Schemes", href: "/admin/schemes", icon: "schemes" },
  { label: "Opportunities", href: "/admin/opportunities", icon: "schemes" },
  { label: "Support", href: "/admin/support", icon: "support" }, { label: "Marketplace", href: "/admin/marketplace", icon: "marketplace" },
  { label: "Networking", href: "/admin/networking", icon: "networking" }, { label: "Meetings", href: "/admin/meetings", icon: "events" }, { label: "Visitors", href: "/admin/visitors", icon: "invite" }, { label: "Referrals", href: "/admin/referrals", icon: "networking" }, { label: "Verify company", href: "/admin/verify", icon: "verify" },
  { label: "Requests", href: "/admin/requests", icon: "support" },
  { label: "Exchange & Partners", href: "/admin/partnerships", icon: "networking" },
  { label: "Content", href: "/admin/content", icon: "content" }, { label: "Audit log", href: "/admin/audit", icon: "audit" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return <Shell links={LINKS} logout={logout} title="National Secretariat" subtitle="Secretariat console" helpHref="/admin/support">{children}</Shell>;
}
