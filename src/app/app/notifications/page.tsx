import Link from "next/link";
import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";

async function markAll() {
  "use server";
  const m = await requireMember();
  await db.notification.updateMany({ where: { memberId: m.id, readAt: null }, data: { readAt: new Date() } });
  revalidatePath("/app", "layout");
}

export default async function Notifications() {
  const m = await requireMember();
  const list = await db.notification.findMany({ where: { memberId: m.id }, orderBy: { createdAt: "desc" }, take: 100 });
  return (
    <div className="card">
      <div className="flex items-center justify-between gap-3"><h1 className="text-2xl">Notifications</h1>
        {list.some((n) => !n.readAt) && <form action={markAll}><button className="btn-ghost text-sm">Mark all read</button></form>}</div>
      <ul className="mt-4 divide-y divide-mist">
        {list.map((n) => (
          <li key={n.id} className={`py-3 ${n.readAt ? "" : "border-l-4 border-teal pl-3"}`}>
            <p className="font-semibold">{n.link ? <Link href={n.link} className="hover:text-bluetext">{n.title}</Link> : n.title}</p>
            {n.body && <p className="text-sm text-slate">{n.body}</p>}
            <p className="text-xs text-stone">{n.createdAt.toLocaleString("en-IN")}</p>
          </li>))}
        {!list.length && <li className="py-6 text-center text-slate">No notifications yet.</li>}
      </ul>
    </div>
  );
}
