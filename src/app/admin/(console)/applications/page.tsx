import Link from "next/link";
import { db } from "@/lib/db";
import { STATUS, fmtTemp } from "@/lib/org";
import { PROFESSIONS } from "@/lib/regform";
import { ArrowRight, BadgeCheck, BarChart3, CircleAlert, CircleCheck, Download, Fingerprint, Infinity as InfinityIcon, PieChart, Search, ShieldCheck, Users } from "lucide-react";

type Row = { id: string; name: string; tempNo: number | null; appRef: string | null; memberType: string; profession: string; status: string; createdAt: Date; submittedAt: Date | null; data: string; communityId: number | null };
type Biz = { name?: string; udyamStatus?: string; gstStatus?: string; cinStatus?: string; constitution?: string; turnoverRange?: string };
const QUEUE = ["SUBMITTED", "UNDER_VERIFICATION", "CLARIFICATION", "DOCS_REQUIRED", "RECOMMENDED"];
const ok = (s?: string) => !!s && s.startsWith("Verified");

function Cred({ on, label, warn }: { on: boolean; label: string; warn?: boolean }) {
  return <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${on ? "bg-tint text-navy" : warn ? "bg-red-50 text-red-800" : "bg-canvas text-slate"}`}>
    {on ? <CircleCheck size={12} aria-hidden /> : warn ? <CircleAlert size={12} aria-hidden /> : null}{label}</span>;
}

export default async function Applications({ searchParams }: { searchParams: Promise<{ status?: string; profession?: string; district?: string; type?: string; q?: string }> }) {
  const sp = await searchParams;
  const { status = "", profession = "", district = "", type = "", q = "" } = sp;
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const [all, usage, openTickets, pendingListings, unverified, docQueue, logs] = await Promise.all([
    db.member.findMany({ where: { role: "member", status: { not: "OTP_PENDING" } }, select: { id: true, name: true, tempNo: true, appRef: true, memberType: true, profession: true, status: true, createdAt: true, submittedAt: true, data: true, communityId: true }, orderBy: { createdAt: "desc" } }),
    db.apiUsage.aggregate({ where: { at: { gte: monthStart } }, _sum: { costPaise: true }, _count: true }),
    db.ticket.count({ where: { status: { in: ["pending", "in_progress"] } } }),
    db.listing.count({ where: { OR: [{ status: "pending" }, { status: "approved", modNote: { not: "" } }] } }),
    db.referral.count({ where: { confirmedValue: { gt: 0 }, verified: false } }),
    db.document.count({ where: { status: { in: ["UPLOADED", "UNDER_REVIEW"] } } }),
    db.auditLog.findMany({ orderBy: { at: "desc" }, take: 6 }),
  ]);
  const rows = (all as Row[]).map((r) => {
    const reg = JSON.parse(r.data).reg ?? {};
    return { ...r, reg, district: String(reg.district ?? ""), businesses: (reg.businesses ?? []) as Biz[], women: reg.gender === "Female", kyc: !!reg.kyc?.verified };
  });
  type R = (typeof rows)[number];
  const count = (f: (r: R) => boolean) => rows.filter(f).length;
  const tally = (key: (r: R) => string) => Object.entries(rows.reduce<Record<string, number>>((a, r) => { const k = key(r) || "—"; a[k] = (a[k] ?? 0) + 1; return a; }, {})).sort((a, b) => b[1] - a[1]);
  const biz = rows.flatMap((r) => r.businesses);
  const ql = q.toLowerCase();
  const list = rows.filter((r) => (!status || r.status === status) && (!profession || r.profession === profession) && (!district || r.district === district) && (!type || r.memberType === type)
    && (!ql || [r.name, fmtTemp(r.tempNo), r.appRef ?? ""].join(" ").toLowerCase().includes(ql))).slice(0, 300);
  const qs = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]).toString();
  const pending = count((r) => QUEUE.includes(r.status));
  const candidate = rows.filter((r) => QUEUE.includes(r.status)).sort((a, b) => +(a.submittedAt ?? a.createdAt) - +(b.submittedAt ?? b.createdAt))[0];
  const districts = tally((r) => r.district).slice(0, 5);
  const turnover = Object.entries(biz.reduce<Record<string, number>>((a, b) => { const k = b.turnoverRange || "Not stated"; a[k] = (a[k] ?? 0) + 1; return a; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const dateOf = (d: Date) => d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  return (
    <div className="space-y-6">
      {/* Operations hero */}
      <section className="rounded-2xl bg-deep p-5 text-white shadow-pop sm:p-7">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="flex items-center gap-4">
            <span className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-white text-navy"><InfinityIcon size={30} aria-hidden /></span>
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2"><span className="font-display text-xl font-bold">BECCI</span><span className="rounded bg-gold/90 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-deep">Secretariat operations console</span></p>
              <p className="text-sm text-tint">Bahujan Entrepreneurs Chamber for Commerce &amp; Industry • Membership registry</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 text-xs"><ShieldCheck size={16} aria-hidden /><span><b className="block">National Secretariat admin</b><span className="text-tint">IDSpay this month: {usage._count} calls · ₹{((usage._sum.costPaise ?? 0) / 100).toFixed(2)} + GST</span></span></span>
            <Link href="/admin/audit" className="btn bg-horizon text-white hover:bg-navy-2">Audit log</Link>
          </div>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-4 border-t border-white/10 pt-5 md:grid-cols-5">
          {([["Registered members", rows.length, `${count((r) => r.status === "ACTIVE")} active`], ["Pending applications", pending, "In review queue"], ["Document queue", docQueue, "Awaiting verification"],
            ["Udyam / GST verified", `${biz.filter((b) => ok(b.udyamStatus)).length} / ${biz.filter((b) => ok(b.gstStatus)).length}`, `${biz.length} businesses`], ["Women applicants", count((r) => r.women), `${rows.length ? Math.round((count((r) => r.women) / rows.length) * 100) : 0}% of registrations`]] as const).map(([l, v, s]) => (
            <div key={l} className="min-w-0"><p className="text-xs font-semibold text-tint">{l}</p><p className="font-display text-3xl font-extrabold">{v}</p><p className="text-xs font-semibold text-lift">{s}</p></div>))}
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <div className="min-w-0 space-y-4">
          {/* Search + quick queues */}
          <form className="card space-y-3 p-4 shadow-pop sm:p-4">
            <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-4 2xl:grid-cols-6">
              <label className="relative sm:col-span-2 md:col-span-4 2xl:col-span-2"><span className="sr-only">Search</span><Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone" aria-hidden /><input name="q" defaultValue={q} placeholder="Search temp ID, name, app ref" className="field bg-[#F1F3FF] pl-10" /></label>
              <select name="status" defaultValue={status} aria-label="Status" className="field bg-[#F1F3FF]"><option value="">All statuses</option>{Object.entries(STATUS).filter(([k]) => !["DRAFT", "OTP_PENDING"].includes(k)).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
              <select name="profession" defaultValue={profession} aria-label="Profession" className="field bg-[#F1F3FF]"><option value="">All professions</option>{PROFESSIONS.map((p) => <option key={p}>{p}</option>)}</select>
              <select name="type" defaultValue={type} aria-label="Member type" className="field bg-[#F1F3FF]"><option value="">All types</option><option>INDIVIDUAL</option><option>BUSINESS</option><option>INSTITUTION</option></select>
              <div className="flex gap-2"><button className="btn flex-1">Filter</button><a href={`/admin/export?${qs}`} className="btn-ghost px-3" aria-label="Export CSV"><Download size={18} aria-hidden /></a></div>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-slate">Quick queues:</span>
              {([["Submitted", "SUBMITTED"], ["Under verification", "UNDER_VERIFICATION"], ["Docs required", "DOCS_REQUIRED"], ["Recommended", "RECOMMENDED"], ["Approved / fee", "APPROVED"], ["Phase 1 only", "TEMPORARY"]] as const).map(([l, s]) => (
                <Link key={s} href={`/admin/applications?status=${s}`} className={`inline-flex min-h-8 items-center rounded-md px-2 font-semibold ${status === s ? "bg-navy text-white" : "bg-tint text-navy hover:bg-[#DFE8FF]"}`}>{l} ({count((r) => r.status === s)})</Link>))}
              <span className="ml-auto text-xs text-slate">Showing {list.length} of {rows.length}</span>
            </div>
          </form>

          {/* Queue table */}
          <div className="overflow-x-auto rounded-2xl border border-line bg-white shadow-pop">
            <table className="w-full min-w-[54rem] text-sm">
              <thead className="th"><tr><th className="p-4">Temp ID / submission</th><th className="p-4">Applicant &amp; profession</th><th className="p-4">District</th><th className="p-4">Credentials status</th><th className="p-4">Status</th><th className="p-4 text-right">Actions</th></tr></thead>
              <tbody>
                {list.map((m, i) => {
                  const b = m.businesses;
                  return (
                    <tr key={m.id} className={`border-t border-line hover:bg-canvas ${i === 0 && QUEUE.includes(m.status) ? "bg-[#F1F3FF]" : ""}`}>
                      <td className="p-4"><p className="font-mono text-xs font-semibold text-ink">{fmtTemp(m.tempNo) || "—"}</p><p className="text-xs text-slate">{dateOf(m.submittedAt ?? m.createdAt)}</p></td>
                      <td className="p-4"><Link href={`/admin/m/${m.id}`} className="font-display font-bold text-navy hover:underline">{b[0]?.name || m.name}</Link><p className="text-xs text-slate">{b[0]?.name ? `${m.name} • ` : ""}{m.profession || m.memberType.toLowerCase()}</p></td>
                      <td className="p-4 text-ink">{m.district || "—"}</td>
                      <td className="p-4"><div className="flex max-w-56 flex-wrap gap-1">
                        <Cred on={m.kyc} label="Aadhaar" />
                        {b.some((x) => x.udyamStatus) && <Cred on={b.some((x) => ok(x.udyamStatus))} label="Udyam" warn={!b.some((x) => ok(x.udyamStatus))} />}
                        {b.some((x) => x.gstStatus) && <Cred on={b.some((x) => ok(x.gstStatus))} label={b.some((x) => ok(x.gstStatus)) ? "GST" : "GST pending"} warn={!b.some((x) => ok(x.gstStatus))} />}
                        <Cred on={!!m.communityId} label={m.communityId ? "BC/OBC listed" : "Community pending"} warn={!m.communityId} />
                      </div></td>
                      <td className="p-4"><span className={m.status === "ACTIVE" ? "pill-teal" : ["REJECTED", "HOLD", "CANCELLED", "EXPIRED"].includes(m.status) ? "pill-red" : "pill"}>{STATUS[m.status]?.label}</span></td>
                      <td className="p-4 text-right"><Link href={`/admin/m/${m.id}`} className={`inline-flex min-h-9 items-center gap-1 rounded-md px-3 text-xs font-bold ${i === 0 && QUEUE.includes(m.status) ? "bg-deep text-white" : "bg-tint text-navy hover:bg-[#DFE8FF]"}`}>Inspect <ArrowRight size={14} aria-hidden /></Link></td>
                    </tr>);
                })}
                {!list.length && <tr><td colSpan={6} className="p-8 text-center text-slate">No applications.</td></tr>}
              </tbody>
            </table>
          </div>

          {/* Distribution */}
          <div className="grid gap-4 md:grid-cols-2">
            <section className="card shadow-pop">
              <h2 className="flex items-center gap-2 text-lg"><BarChart3 size={20} aria-hidden />District concentration</h2>
              <p className="mt-1 text-sm text-slate">Registrations across districts (top 5).</p>
              <ul className="mt-4 space-y-3 text-sm">{districts.map(([k, n], i) => (
                <li key={k}><div className="flex justify-between gap-2 font-semibold text-ink"><span className="truncate">{k}</span><span>{n} ({Math.round((n / rows.length) * 100)}%)</span></div>
                  <div className="mt-1 h-2 rounded-full bg-canvas"><div className={`h-2 rounded-full ${["bg-deep", "bg-navy-2", "bg-horizon", "bg-bluetext", "bg-lift"][i]}`} style={{ width: `${(n / rows.length) * 100}%` }} /></div></li>))}
                {!districts.length && <li className="text-slate">No data</li>}</ul>
            </section>
            <section className="card shadow-pop">
              <div className="flex items-center justify-between gap-2"><h2 className="flex items-center gap-2 text-lg"><PieChart size={20} aria-hidden />Enterprise scale mix</h2><span className="pill-gold">Turnover</span></div>
              <p className="mt-1 text-sm text-slate">Declared annual turnover of registered businesses.</p>
              <div className="mt-4 grid grid-cols-3 gap-2">{turnover.map(([k, n]) => (
                <div key={k} className="min-w-0 rounded-lg bg-canvas p-3"><p className="truncate text-[11px] font-bold uppercase tracking-wider text-slate" title={k}>{k}</p><p className="font-display text-2xl font-extrabold text-navy">{biz.length ? Math.round((n / biz.length) * 100) : 0}%</p><p className="text-xs text-slate">{n} units</p></div>))}
                {!turnover.length && <p className="col-span-3 text-sm text-slate">No businesses yet.</p>}</div>
              <div className="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-3 text-center text-xs">
                <Link href="/admin/support" className="rounded-md p-2 hover:bg-canvas"><b className="block font-display text-lg text-navy">{openTickets}</b>Open tickets</Link>
                <Link href="/admin/marketplace" className="rounded-md p-2 hover:bg-canvas"><b className="block font-display text-lg text-navy">{pendingListings}</b>Listings</Link>
                <Link href="/admin/networking" className="rounded-md p-2 hover:bg-canvas"><b className="block font-display text-lg text-navy">{unverified}</b>Referrals</Link>
              </div>
            </section>
          </div>
        </div>

        <aside className="space-y-4">
          {/* Review candidate */}
          <section className="card shadow-pop">
            <div className="flex items-center justify-between"><span className="rounded bg-tint px-2 py-0.5 text-xs font-bold text-navy">Next in review queue</span><span className="text-xs font-semibold text-slate">{pending} pending</span></div>
            {candidate ? <>
              <div className="mt-4 flex items-center gap-3">
                <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-deep font-display text-lg font-bold text-white">{candidate.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase()}</span>
                <div className="min-w-0"><p className="truncate font-display text-xl font-bold text-navy">{candidate.name}</p><p className="truncate text-sm text-slate">{candidate.businesses[0]?.name || candidate.profession}</p><p className="text-xs text-slate">{[candidate.district, candidate.reg.addrState].filter(Boolean).join(", ")}</p></div>
              </div>
              <div className="mt-4 rounded-xl bg-canvas p-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate">Credentials &amp; statutory validation</p>
                <ul className="mt-2 space-y-2 text-sm">
                  {([["Aadhaar (DigiLocker)", candidate.kyc ? "Linked" : "Manual", candidate.kyc, Fingerprint],
                    ["Community list", candidate.communityId ? "Listed" : "Pending", !!candidate.communityId, Users],
                    ...candidate.businesses.slice(0, 1).flatMap((b) => [b.udyamStatus && ["Udyam", b.udyamStatus, ok(b.udyamStatus), BadgeCheck], b.gstStatus && ["GSTIN", b.gstStatus, ok(b.gstStatus), BadgeCheck]].filter(Boolean))] as [string, string, boolean, typeof Users][]).map(([k, v, good, Icon]) => (
                    <li key={k} className="flex items-center gap-2 rounded-lg bg-white p-2"><Icon size={18} className="shrink-0 text-navy" aria-hidden /><span className="min-w-0 flex-1 font-semibold text-ink">{k}</span><span className={good ? "pill-teal" : "pill"}>{v}</span></li>))}
                </ul>
              </div>
              <Link href={`/admin/m/${candidate.id}`} className="btn mt-4 w-full bg-deep">Open review &amp; decision <ArrowRight size={16} aria-hidden /></Link>
            </> : <p className="mt-4 text-sm text-slate">No applications awaiting review.</p>}
          </section>

          {/* Audit ledger */}
          <section className="card shadow-pop">
            <div className="flex items-center justify-between"><h2 className="text-lg">Secretariat audit ledger</h2><Link href="/admin/audit" className="text-xs font-semibold text-bluetext">View all</Link></div>
            <ul className="mt-3 space-y-3 text-sm">{logs.map((l) => (
              <li key={l.id} className="flex gap-2"><span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full bg-horizon" /><span className="min-w-0"><span className="block break-words font-semibold text-ink">{l.action}</span><span className="text-xs text-slate">{dateOf(l.at)}</span></span></li>))}
              {!logs.length && <li className="text-slate">No activity yet.</li>}</ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
