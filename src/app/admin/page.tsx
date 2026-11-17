import Link from "next/link";
import { db } from "@/lib/db";
import { STATUS, fmtTemp } from "@/lib/org";
import { PROFESSIONS } from "@/lib/regform";
import { BadgeCheck, Building2, CircleCheck, Clock, FileCheck2, Inbox, LifeBuoy, Send, Store, ThumbsUp, UserCheck, Users } from "lucide-react";

type Row = { id: string; name: string; tempNo: number | null; appRef: string | null; memberType: string; profession: string; status: string; createdAt: Date; data: string };

export default async function Applications({ searchParams }: { searchParams: Promise<{ status?: string; profession?: string; district?: string; type?: string; q?: string }> }) {
  const sp = await searchParams;
  const { status = "", profession = "", district = "", type = "", q = "" } = sp;
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const [all, usage, openTickets, pendingListings, unverified] = await Promise.all([
    db.member.findMany({ where: { role: "member", status: { not: "OTP_PENDING" } }, select: { id: true, name: true, tempNo: true, appRef: true, memberType: true, profession: true, status: true, createdAt: true, data: true }, orderBy: { createdAt: "desc" } }),
    db.apiUsage.aggregate({ where: { at: { gte: monthStart } }, _sum: { costPaise: true }, _count: true }),
    db.ticket.count({ where: { status: { in: ["pending", "in_progress"] } } }),
    db.listing.count({ where: { OR: [{ status: "pending" }, { status: "approved", modNote: { not: "" } }] } }),
    db.referral.count({ where: { confirmedValue: { gt: 0 }, verified: false } }),
  ]);
  const rows = (all as Row[]).map((r) => { const reg = JSON.parse(r.data).reg ?? {}; return { ...r, district: String(reg.district ?? ""), state: String(reg.addrState ?? ""), businesses: (reg.businesses ?? []) as { udyamStatus?: string; gstStatus?: string; constitution?: string; turnoverRange?: string }[], women: reg.gender === "Female" }; });
  const count = (f: (r: (typeof rows)[number]) => boolean) => rows.filter(f).length;
  const tally = (key: (r: (typeof rows)[number]) => string) => Object.entries(rows.reduce<Record<string, number>>((a, r) => { const k = key(r) || "—"; a[k] = (a[k] ?? 0) + 1; return a; }, {})).sort((a, b) => b[1] - a[1]);
  const biz = rows.flatMap((r) => r.businesses);
  const ql = q.toLowerCase();
  const list = rows.filter((r) => (!status || r.status === status) && (!profession || r.profession === profession) && (!district || r.district === district) && (!type || r.memberType === type)
    && (!ql || [r.name, fmtTemp(r.tempNo), r.appRef ?? ""].join(" ").toLowerCase().includes(ql))).slice(0, 300);
  const qs = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]).toString();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div><p className="kicker">National Secretariat</p><h1 className="mt-1 text-2xl">Membership dashboard</h1></div>
        <p className="text-sm text-slate">IDSpay this month: {usage._count} calls · ₹{((usage._sum.costPaise ?? 0) / 100).toFixed(2)} + GST</p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-8">
        {([["Registered", rows.length, "", Users], ["Phase 1 only", count((r) => r.status === "TEMPORARY"), "TEMPORARY", Inbox], ["Submitted", count((r) => r.status === "SUBMITTED"), "SUBMITTED", Send],
          ["Under verification", count((r) => ["UNDER_VERIFICATION", "CLARIFICATION", "DOCS_REQUIRED"].includes(r.status)), "UNDER_VERIFICATION", Clock], ["Recommended", count((r) => r.status === "RECOMMENDED"), "RECOMMENDED", ThumbsUp],
          ["Approved / pending fee", count((r) => r.status === "APPROVED"), "APPROVED", CircleCheck], ["Active members", count((r) => r.status === "ACTIVE"), "ACTIVE", UserCheck], ["Women applicants", count((r) => r.women), "", Users]] as const).map(([l, v, s, Icon]) => (
          <Link key={l} href={s ? `/admin?status=${s}` : "/admin"} className="card p-4 transition-colors hover:border-navy sm:p-4"><span className="flex size-9 items-center justify-center rounded-lg bg-tint text-navy"><Icon size={18} aria-hidden /></span><p className="mt-3 font-display text-2xl font-extrabold text-navy">{v}</p><p className="text-xs text-slate">{l}</p></Link>))}
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {([["Businesses", biz.length, Building2], ["Udyam verified", biz.filter((b) => b.udyamStatus?.startsWith("Verified")).length, BadgeCheck], ["GST verified", biz.filter((b) => b.gstStatus?.startsWith("Verified")).length, FileCheck2],
          ["Open tickets", openTickets, LifeBuoy], ["Listings to moderate / referrals to verify", `${pendingListings} / ${unverified}`, Store]] as const).map(([l, v, Icon]) => <div key={l} className="card p-4 sm:p-4"><span className="flex size-9 items-center justify-center rounded-lg bg-canvas text-navy"><Icon size={18} aria-hidden /></span><p className="mt-3 font-display text-2xl font-extrabold text-navy">{v}</p><p className="text-xs text-slate">{l}</p></div>)}
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {([["By profession", tally((r) => r.profession)], ["By district", tally((r) => r.district).slice(0, 8)], ["By constitution", Object.entries(biz.reduce<Record<string, number>>((a, b) => { const k = b.constitution || "—"; a[k] = (a[k] ?? 0) + 1; return a; }, {}))]] as const).map(([t, data]) => (
          <div key={t} className="card"><h2 className="kicker">{t}</h2>
            <ul className="mt-2 space-y-1 text-sm">{data.map(([k, n]) => <li key={k} className="flex justify-between gap-2"><span className="truncate">{k}</span><span className="font-semibold">{n}</span></li>)}{!data.length && <li className="text-slate">No data</li>}</ul></div>))}
      </div>

      <form className="card grid gap-2 sm:grid-cols-6">
        <input name="q" defaultValue={q} placeholder="Name / temp ID / app ref" className="field sm:col-span-2" />
        <select name="status" defaultValue={status} className="field"><option value="">All statuses</option>{Object.entries(STATUS).filter(([k]) => !["DRAFT", "OTP_PENDING"].includes(k)).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
        <select name="profession" defaultValue={profession} className="field"><option value="">All professions</option>{PROFESSIONS.map((p) => <option key={p}>{p}</option>)}</select>
        <select name="type" defaultValue={type} className="field"><option value="">All types</option><option>INDIVIDUAL</option><option>BUSINESS</option><option>INSTITUTION</option></select>
        <div className="flex gap-2"><button className="btn flex-1">Filter</button><a href={`/admin/export?${qs}`} className="btn-ghost">CSV</a></div>
      </form>

      <div className="overflow-x-auto rounded-2xl border border-line bg-white">
        <table className="w-full min-w-[52rem] text-sm">
          <thead className="th"><tr><th className="p-3">Applicant</th><th className="p-3">Temp ID / App ref</th><th className="p-3">Type · Profession</th><th className="p-3">District</th><th className="p-3">Status</th><th className="p-3">Registered</th></tr></thead>
          <tbody>
            {list.map((m) => (
              <tr key={m.id} className="border-t border-line hover:bg-canvas">
                <td className="p-3"><Link href={`/admin/m/${m.id}`} className="font-semibold text-bluetext">{m.name}</Link></td>
                <td className="p-3 font-mono text-xs">{fmtTemp(m.tempNo)}<br />{m.appRef ?? ""}</td>
                <td className="p-3">{m.memberType.toLowerCase()} · {m.profession}</td>
                <td className="p-3">{m.district}</td>
                <td className="p-3"><span className={m.status === "ACTIVE" ? "pill-teal" : ["REJECTED", "HOLD", "CANCELLED", "EXPIRED"].includes(m.status) ? "pill-red" : "pill"}>{STATUS[m.status]?.label}</span></td>
                <td className="p-3">{m.createdAt.toLocaleDateString("en-IN")}</td>
              </tr>))}
            {!list.length && <tr><td colSpan={6} className="p-6 text-center text-slate">No applications.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
