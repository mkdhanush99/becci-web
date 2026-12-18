import { describeScope, memberWhere } from "@/lib/jurisdiction";
import { avatarUrl } from "@/lib/avatar";
import { scopedMemberIds } from "@/lib/jurisdiction-server";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { STATUS, fmtTemp } from "@/lib/org";
import { PROFESSIONS } from "@/lib/regform";
import { humanAction } from "@/lib/audit-view";
import { day, when } from "@/lib/format";
import { AdminHeader } from "@/design/admin-shell";
import { FilterBar, FilterSearch, FilterSelect, QueueTabs, TD, TR, Table } from "@/design/admin-list";
import { Avatar, ButtonLink, KpiRow, StatusPill, btnClass, type Tone } from "@/design/ui";

type Row = { id: string; name: string; tempNo: number | null; appRef: string | null; memberType: string; profession: string; status: string; createdAt: Date; submittedAt: Date | null; data: string; communityId: number | null };
type Biz = { name?: string; udyamStatus?: string; gstStatus?: string; cinStatus?: string; constitution?: string; turnoverRange?: string };
const QUEUE = ["SUBMITTED", "UNDER_VERIFICATION", "CLARIFICATION", "DOCS_REQUIRED", "RECOMMENDED"];
const ok = (s?: string) => !!s && s.startsWith("Verified");

const credTone = (on: boolean, warn?: boolean): Tone => (on ? "success" : warn ? "warning" : "neutral");
function Cred({ on, label, warn }: { on: boolean; label: string; warn?: boolean }) {
  return <StatusPill tone={credTone(on, warn)}>{label}</StatusPill>;
}
const statusTone = (s: string): Tone => (s === "ACTIVE" ? "success" : ["REJECTED", "HOLD", "CANCELLED", "EXPIRED"].includes(s) ? "error" : QUEUE.includes(s) ? "warning" : "neutral");

export const metadata = { title: "Applications" };

export default async function Applications({ searchParams }: { searchParams: Promise<{ status?: string; profession?: string; district?: string; type?: string; q?: string }> }) {
  const a = await requireAdmin("operations", "see", { scoped: true });
  const scoped = !a.scope.national;
  const ids = await scopedMemberIds(a.scope);
  const sp = await searchParams;
  const { status = "", profession = "", district = "", type = "", q = "" } = sp;
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const [all, usage, openTickets, pendingListings, unverified, docQueue, logs] = await Promise.all([
    db.member.findMany({ where: { role: "member", status: { not: "OTP_PENDING" }, ...memberWhere(a.scope) }, select: { id: true, name: true, tempNo: true, appRef: true, memberType: true, profession: true, status: true, createdAt: true, submittedAt: true, data: true, communityId: true }, orderBy: { createdAt: "desc" } }),
    db.apiUsage.aggregate({ where: { at: { gte: monthStart } }, _sum: { costPaise: true }, _count: true }),
    db.ticket.count({ where: { status: { in: ["pending", "in_progress"] } } }),
    db.listing.count({ where: { OR: [{ status: "pending" }, { status: "approved", modNote: { not: "" } }] } }),
    db.referral.count({ where: { confirmedValue: { gt: 0 }, verified: false } }),
    db.document.count({ where: { status: { in: ["UPLOADED", "UNDER_REVIEW"] }, ...(ids ? { memberId: { in: ids } } : {}) } }),
    db.auditLog.findMany({ where: scoped ? { actorId: a.id } : {}, orderBy: { at: "desc" }, take: 6 }),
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

  const quick: [string, string][] = [["Submitted", "SUBMITTED"], ["Under verification", "UNDER_VERIFICATION"], ["Docs required", "DOCS_REQUIRED"], ["Recommended", "RECOMMENDED"], ["Approved, fee due", "APPROVED"], ["Phase 1 only", "TEMPORARY"]];
  const women = count((r) => r.women);
  const bar = (n: number, total: number) => (
    <span aria-hidden className="mt-1 block h-1.5 rounded-full bg-bg-muted"><span className="block h-1.5 rounded-full bg-action-primary" style={{ width: `${total ? (n / total) * 100 : 0}%` }} /></span>
  );

  return (
    <>
      <AdminHeader title="Applications" lead={scoped ? `Membership registry and review queue for your jurisdiction: ${describeScope(a.scope)}.` : `Membership registry and review queue. IDSpay this month: ${usage._count} call${usage._count === 1 ? "" : "s"}, ₹${((usage._sum.costPaise ?? 0) / 100).toFixed(2)} + GST.`}
        actions={<a href={`/admin/export?${qs}`} className={btnClass("secondary")}>Export CSV</a>} />
      <KpiRow items={[
        { label: "Registered members", value: rows.length, note: `${count((r) => r.status === "ACTIVE")} active`, href: "/admin/applications" },
        { label: "Pending applications", value: pending, note: "in the review queue" },
        { label: "Document queue", value: docQueue, note: "awaiting verification", href: scoped ? undefined : "/admin/verify" },
        { label: "Udyam / GST verified", value: `${biz.filter((b) => ok(b.udyamStatus)).length} / ${biz.filter((b) => ok(b.gstStatus)).length}`, note: `of ${biz.length} businesses` },
        { label: "Women applicants", value: women, note: `${rows.length ? Math.round((women / rows.length) * 100) : 0}% of registrations` },
      ]} />

      <div className="mt-8 grid gap-8 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0">
          <FilterBar action="/admin/applications">
            <FilterSearch value={q} placeholder="Temp ID, name or app ref" />
            <FilterSelect name="status" value={status} label="Status" options={Object.entries(STATUS).filter(([k]) => !["DRAFT", "OTP_PENDING"].includes(k)).map(([k, v]) => [k, v.label])} />
            <FilterSelect name="profession" value={profession} label="Profession" options={PROFESSIONS.map((p) => [p, p])} />
            <FilterSelect name="type" value={type} label="Type" options={[["INDIVIDUAL", "individual"], ["BUSINESS", "business"], ["INSTITUTION", "institution"]]} />
          </FilterBar>
          <div className="mt-4"><QueueTabs items={quick.map(([l, k]) => ({ label: l, href: `/admin/applications?status=${k}`, active: status === k, count: count((r) => r.status === k) }))} /></div>
          <p className="t-caption mt-4 text-text-secondary">Showing {list.length} of {rows.length}</p>
          <Table className="mt-2" min={900} head={["Temp ID", "Applicant", "District", "Credentials", "Status", ""]}>
            {list.map((m) => {
              const b = m.businesses;
              return (
                <tr key={m.id} className={TR}>
                  <td className={TD}><p className="font-mono text-[14px] text-text-primary">{fmtTemp(m.tempNo) || "—"}</p><p className="t-caption text-text-secondary">{day(m.submittedAt ?? m.createdAt)}</p></td>
                  <td className={TD}><Link href={`/admin/m/${m.id}`} className="font-medium text-text-accent hover:underline">{b[0]?.name || m.name}</Link><p className="t-caption text-text-secondary">{b[0]?.name ? `${m.name} · ` : ""}{m.profession || m.memberType.toLowerCase()}</p></td>
                  <td className={TD}>{m.district || "—"}</td>
                  <td className={TD}><div className="flex max-w-64 flex-wrap gap-1">
                    <Cred on={m.kyc} label="Aadhaar" />
                    {b.some((x) => x.udyamStatus) && <Cred on={b.some((x) => ok(x.udyamStatus))} label="Udyam" warn={!b.some((x) => ok(x.udyamStatus))} />}
                    {b.some((x) => x.gstStatus) && <Cred on={b.some((x) => ok(x.gstStatus))} label={b.some((x) => ok(x.gstStatus)) ? "GST" : "GST pending"} warn={!b.some((x) => ok(x.gstStatus))} />}
                    <Cred on={!!m.communityId} label={m.communityId ? "BC/OBC listed" : "Community pending"} warn={!m.communityId} />
                  </div></td>
                  <td className={TD}><StatusPill tone={statusTone(m.status)}>{STATUS[m.status]?.label ?? m.status}</StatusPill></td>
                  <td className={`${TD} text-right`}><Link href={`/admin/m/${m.id}`} className="t-label-m inline-flex min-h-10 items-center text-text-accent hover:underline">Review</Link></td>
                </tr>);
            })}
            {!list.length && <tr><td colSpan={6} className="t-body-s px-4 py-8 text-center text-text-secondary">No applications match these filters.</td></tr>}
          </Table>

          <div className="mt-10 grid gap-8 md:grid-cols-2">
            <section>
              <h2 className="t-h3 text-text-primary">Top districts</h2>
              <ul className="mt-3 flex flex-col gap-3">{districts.map(([k, n]) => (
                <li key={k} className="t-body-s"><div className="flex justify-between gap-2 text-text-primary"><span className="truncate">{k}</span><span className="tabular-nums text-text-secondary">{n} · {Math.round((n / rows.length) * 100)}%</span></div>{bar(n, rows.length)}</li>))}
                {!districts.length && <li className="t-body-s text-text-secondary">No registrations yet.</li>}</ul>
            </section>
            <section>
              <h2 className="t-h3 text-text-primary">Declared turnover</h2>
              <ul className="mt-3 flex flex-col gap-3">{turnover.map(([k, n]) => (
                <li key={k} className="t-body-s"><div className="flex justify-between gap-2 text-text-primary"><span className="truncate">{k}</span><span className="tabular-nums text-text-secondary">{n} · {biz.length ? Math.round((n / biz.length) * 100) : 0}%</span></div>{bar(n, biz.length)}</li>))}
                {!turnover.length && <li className="t-body-s text-text-secondary">No businesses yet.</li>}</ul>
              {!scoped && <p className="t-caption mt-4 text-text-secondary">Also open: <Link href="/admin/support" className="text-text-accent hover:underline">{openTickets} tickets</Link> · <Link href="/admin/marketplace" className="text-text-accent hover:underline">{pendingListings} listings</Link> · <Link href="/admin/networking" className="text-text-accent hover:underline">{unverified} referral values to verify</Link></p>}
            </section>
          </div>
        </div>

        <aside className="flex flex-col gap-8">
          <section className="rounded-ds-lg border border-border-default bg-bg-surface p-5">
            <div className="flex items-center justify-between"><h2 className="t-h4 text-text-primary">Next in review</h2><span className="t-caption tabular-nums text-text-secondary">{pending} pending</span></div>
            {candidate ? <>
              <div className="mt-4 flex items-center gap-3">
                <Avatar name={candidate.name} src={avatarUrl(candidate.id, candidate.data)} size="m" />
                <div className="min-w-0"><p className="t-h4 truncate text-text-primary">{candidate.name}</p><p className="t-body-s truncate text-text-secondary">{candidate.businesses[0]?.name || candidate.profession}</p><p className="t-caption text-text-secondary">{[candidate.district, candidate.reg.addrState].filter(Boolean).join(", ")}</p></div>
              </div>
              <ul className="mt-4 divide-y divide-border-subtle border-y border-border-subtle">
                {([["Aadhaar (DigiLocker)", candidate.kyc ? "Linked" : "Manual", candidate.kyc],
                  ["Community list", candidate.communityId ? "Listed" : "Pending", !!candidate.communityId],
                  ...candidate.businesses.slice(0, 1).flatMap((b) => [b.udyamStatus && ["Udyam", b.udyamStatus, ok(b.udyamStatus)], b.gstStatus && ["GSTIN", b.gstStatus, ok(b.gstStatus)]].filter(Boolean))] as [string, string, boolean][]).map(([k, v, good]) => (
                  <li key={k} className="t-body-s flex items-center justify-between gap-2 py-2"><span className="text-text-primary">{k}</span><StatusPill tone={good ? "success" : "neutral"}>{v}</StatusPill></li>))}
              </ul>
              <ButtonLink href={`/admin/m/${candidate.id}`} icon="arrow-right" className="mt-4 w-full">Open review</ButtonLink>
            </> : <p className="t-body-s mt-3 text-text-secondary">No applications awaiting review.</p>}
          </section>
          <section>
            <div className="flex items-center justify-between"><h2 className="t-h4 text-text-primary">Recent activity</h2><Link href="/admin/audit" className="t-label-m text-text-accent hover:underline">Audit log</Link></div>
            <ul className="mt-3 flex flex-col gap-3">{logs.map((l) => (
              <li key={l.id} className="t-body-s"><p className="break-words text-text-primary">{humanAction(l.action)}</p><p className="t-caption text-text-secondary">{when(l.at)}</p></li>))}
              {!logs.length && <li className="t-body-s text-text-secondary">No activity yet.</li>}</ul>
          </section>
        </aside>
      </div>
    </>
  );
}
