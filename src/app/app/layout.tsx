import Link from "next/link";
import { requireMember, can } from "@/lib/auth";
import { db } from "@/lib/db";
import { FEATURES } from "@/lib/org";
import { logout } from "../login/actions";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const m = await requireMember();
  const [unread, pendingReq] = await Promise.all([
    db.notification.count({ where: { memberId: m.id, readAt: null } }),
    db.contactRequest.count({ where: { toId: m.id, status: "pending", expiresAt: { gt: new Date() } } }),
  ]);
  const links: [string, string, number?][] = [["Overview", "/app"], ["Notifications", "/app/notifications", unread],
    ...Object.entries(FEATURES).filter(([k]) => k !== "dashboard" && can(m, k)).map(([k, l]) => [l, `/app/${k}`] as [string, string]),
    ...(can(m, "directory") ? [["Contact requests", "/app/requests", pendingReq] as [string, string, number]] : []),
    ["Profile & privacy", "/app/profile"], ["Identity (DigiLocker)", "/app/kyc"], ["Devices", "/app/devices"]];
  return (
    <div className="wrap grid gap-6 py-8 md:grid-cols-[14rem_1fr] print:block">
      <aside className="min-w-0 print:hidden">
        <p className="font-display font-bold text-navy">{m.name}</p>
        <p className="text-sm text-slate">{m.memberNo ? `Member #${m.memberNo}` : "Applicant"}{m.category && ` · ${m.category.name}`}</p>
        <nav className="mt-4 flex gap-1 overflow-x-auto md:flex-col">
          {links.map(([l, h, n]) => <Link key={h} href={h} className="flex shrink-0 items-center justify-between gap-2 rounded-md px-3 py-2.5 text-sm text-slate hover:bg-tint hover:text-navy">{l}{!!n && <span className="rounded-full bg-teal px-2 text-xs font-bold text-white">{n}</span>}</Link>)}
          <form action={logout}><button className="w-full rounded-md px-3 py-2.5 text-left text-sm text-slate hover:bg-tint">Log out</button></form>
        </nav>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
