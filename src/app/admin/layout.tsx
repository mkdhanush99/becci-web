import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { logout } from "../login/actions";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return (
    <div className="wrap py-8">
      <nav className="mb-6 flex gap-1 overflow-x-auto border-b border-mist pb-2">
        {[["Applications", "/admin"], ["Categories & access", "/admin/categories"], ["Communities", "/admin/castes"], ["Schemes", "/admin/schemes"], ["Support", "/admin/support"], ["Marketplace", "/admin/marketplace"], ["Networking", "/admin/networking"], ["Verify company", "/admin/verify"], ["Content", "/admin/content"], ["Audit log", "/admin/audit"]].map(([l, h]) => (
          <Link key={h} href={h} className="shrink-0 rounded-md px-3 py-2 text-sm font-semibold text-slate hover:bg-tint hover:text-navy">{l}</Link>))}
        <form action={logout} className="ml-auto"><button className="rounded-md px-3 py-2 text-sm text-slate hover:bg-tint">Log out</button></form>
      </nav>
      {children}
    </div>
  );
}
