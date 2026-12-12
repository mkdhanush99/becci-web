import { requireMember, can } from "@/lib/auth";
import { db } from "@/lib/db";
import { FEATURES } from "@/lib/org";
import Shell, { type NavLink } from "@/components/Shell";
import { logout } from "../login/actions";
import { formatMemberNo } from "@/lib/member-no";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const m = await requireMember();
  const [unread, pendingReq] = await Promise.all([
    db.notification.count({ where: { memberId: m.id, readAt: null } }),
    db.contactRequest.count({ where: { toId: m.id, status: "pending", expiresAt: { gt: new Date() } } }),
  ]);
  const links: NavLink[] = [{ label: "Overview", href: "/app", icon: "overview" }, { label: "Notifications", href: "/app/notifications", icon: "bell", badge: unread },
    ...Object.entries(FEATURES).filter(([k]) => k !== "dashboard" && can(m, k)).map(([k, l]) => ({ label: l, href: `/app/${k}`, icon: k as NavLink["icon"] })),
    ...(can(m, "directory") ? [{ label: "Contact requests", href: "/app/requests", icon: "requests", badge: pendingReq } as NavLink] : []),
    { label: "Profile & privacy", href: "/app/profile", icon: "profile" }, { label: "Identity (DigiLocker)", href: "/app/kyc", icon: "kyc" }, { label: "Devices", href: "/app/devices", icon: "devices" }];
  return (
    <Shell links={links} logout={logout} helpHref={can(m, "support") ? "/app/support" : "/contact"} title={m.name} subtitle={m.memberNo ? `${formatMemberNo(m.memberNo)}${m.category ? ` · ${m.category.name}` : ""}` : "Applicant portal"}>
      {children}
    </Shell>
  );
}
