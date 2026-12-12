// Figma U2 · Member search and filters — Desktop 1440 (23:178), Laptop 1024 (25:1263), phone read-only (44:2012)
import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { canAct, level } from "@/lib/admin-roles";
import { adminMembers } from "@/lib/admin-data";
import { describeScope } from "@/lib/jurisdiction";
import { ROLES } from "@/lib/bdp";
import { DUE_DAYS, today } from "@/lib/membership";
import { FilterBar, FilterSearch, FilterSelect, Pager } from "@/design/admin-list";
import { AdminHeader } from "@/design/admin-shell";
import { birthdaysToday } from "@/lib/birthday";
import { BirthdayButton } from "./BirthdayButton";
import { EmptyState, StatusPill, btnClass } from "@/design/ui";

export const metadata = { title: "Members" };
const PER = 25;
const COMPLETION: Record<string, [number, number, string]> = { low: [0, 49, "Below 50%"], mid: [50, 79, "50–79%"], high: [80, 100, "80% or more"] };

export default async function Members({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const a = await requireAdmin("members.view", "see", { scoped: true });
  const { done, ...sp } = await searchParams;
  const { q = "", state = "", role = "", status = "", completion = "", flag = "", page = "1" } = sp;
  const publicOnly = level(a.adminRole, "members.view") === "public";
  const contactSearch = canAct(a.adminRole, "members.reveal");
  let rows = await adminMembers(a.scope);
  const t0 = today();
  const dueIds = status === "due" ? new Set((await db.member.findMany({ where: { status: "ACTIVE", validUntil: { gte: t0, lte: new Date(t0.getTime() + DUE_DAYS * 864e5) } }, select: { id: true } })).map((x) => x.id)) : null;
  const dupeIds = flag === "duplicate" ? new Set((await db.adminNote.findMany({ where: { kind: "duplicate", open: true }, select: { memberId: true } })).map((n) => n.memberId)) : null;
  let contactHits: Set<string> | null = null;
  const digits = q.replace(/\D/g, "");
  if (contactSearch && (digits.length >= 6 || q.includes("@"))) {
    const hits = await db.member.findMany({ where: digits.length >= 6 ? { mobile: { contains: digits } } : { email: { contains: q.toLowerCase() } }, select: { id: true } });
    contactHits = new Set(hits.map((h) => h.id));
  }
  const ql = q.toLowerCase().trim();
  const states = [...new Set(rows.map((r) => r.state).filter(Boolean))].sort();
  rows = rows.filter((r) => (!state || r.state === state) && (!role || r.primaryRole === role)
    && (!status || (status === "due" ? dueIds!.has(r.id) : status === "suspended" ? r.account === "Suspended" : status === "active" ? r.account === "Active" : r.membership.label.toLowerCase() === status))
    && (!completion || (r.completion >= COMPLETION[completion][0] && r.completion <= COMPLETION[completion][1]))
    && (!dupeIds || dupeIds.has(r.id))
    && (!ql || contactHits?.has(r.id) || [r.regId, r.name, r.district, r.state, r.primaryRole, r.membership.label, r.account].join(" ").toLowerCase().includes(ql)));
  const pages = Math.max(1, Math.ceil(rows.length / PER)), pg = Math.min(pages, Math.max(1, Number(page) || 1));
  const shown = rows.slice((pg - 1) * PER, pg * PER);
  const qs = (patch: Record<string, string>) => `/admin/members?${new URLSearchParams(Object.entries({ ...sp, ...patch }).filter(([, v]) => v) as [string, string][])}`;
  return (
    <>
      <AdminHeader title="Members" lead={`${a.scope.national ? "" : `Your jurisdiction: ${describeScope(a.scope)}. `}Search by registration ID, name, state, district, profession or status.${contactSearch ? " Mobile and email search is available to your role." : " Contact data is searchable only for roles allowed to see it."}`}
        actions={<div className="flex flex-wrap items-start gap-2">{canAct(a.adminRole, "operations") && <BirthdayButton today={(await birthdaysToday().catch(() => [])).length} />}{!publicOnly && <a href={qs({}).replace("/admin/members?", "/admin/members/export?")} className={btnClass("secondary")}>Export (audited)</a>}</div>} />
      {done === "deleted" && <div role="status" className="mb-4 rounded-ds-md bg-status-success-bg px-4 py-3 t-body-s text-text-primary">Account deleted. The mobile number can register again from the start. A database backup was kept on the server and the deletion is in the audit log.</div>}
      <FilterBar action="/admin/members" hidden={flag ? { flag } : undefined}>
        <FilterSearch value={q} placeholder="Search members" />
        <FilterSelect name="state" value={state} label="State" options={states.map((s) => [s, s])} />
        <FilterSelect name="role" value={role} label="Profession" options={ROLES.map((r) => [r.title.split(" / ")[0], r.title.split(" / ")[0]])} />
        <FilterSelect name="status" value={status} label="Status" options={[["active", "active"], ["due", `renewal due (${DUE_DAYS} days)`], ["expired", "expired"], ["suspended", "suspended"], ["pending", "membership pending"], ["not applied", "not applied"]]} />
        <FilterSelect name="completion" value={completion} label="Completion" options={Object.entries(COMPLETION).map(([k, v]) => [k, v[2]])} />
      </FilterBar>
      <p className="t-caption mt-4 text-text-secondary">{rows.length} result{rows.length === 1 ? "" : "s"}{flag === "duplicate" ? " · open duplicate flags" : ""}</p>
      {!shown.length ? <EmptyState icon="users" title="No members match">Change the search or clear the filters.</EmptyState> : (
        <>
          <div className="mt-3 hidden overflow-x-auto rounded-ds-md border border-border-default bg-bg-surface md:block">
            <table className="t-body-m w-full min-w-[880px]">
              <thead className="t-label-s bg-bg-subtle text-left text-text-secondary"><tr>
                <th className="px-4 py-3 font-medium">Registration ID</th><th className="px-4 py-3 font-medium">Name</th><th className="px-4 py-3 font-medium">Primary role</th>
                {!publicOnly && <><th className="px-4 py-3 font-medium">District</th><th className="hidden px-4 py-3 font-medium xl:table-cell">Businesses</th><th className="hidden px-4 py-3 font-medium xl:table-cell">Completion</th><th className="px-4 py-3 font-medium">Account</th><th className="px-4 py-3 font-medium">Membership</th></>}
              </tr></thead>
              <tbody>{shown.map((r) => (
                <tr key={r.id} className="border-t border-border-subtle hover:bg-bg-subtle">
                  <td className="px-4 py-3 font-mono text-[14px]">{publicOnly ? r.regId : <Link href={`/admin/members/${r.id}`} className="text-text-primary hover:text-text-accent hover:underline">{r.regId}</Link>}</td>
                  <td className="px-4 py-3">{publicOnly ? r.name : <Link href={`/admin/members/${r.id}`} className="hover:underline">{r.name}</Link>}</td>
                  <td className="px-4 py-3">{r.primaryRole}</td>
                  {!publicOnly && <>
                    <td className="px-4 py-3">{r.district || "—"}</td><td className="hidden px-4 py-3 xl:table-cell">{r.businesses}</td><td className="hidden px-4 py-3 xl:table-cell">{r.completion}%</td>
                    <td className="px-4 py-3"><StatusPill tone={r.account === "Active" ? "success" : "error"}>{r.account}</StatusPill></td>
                    <td className="px-4 py-3"><StatusPill tone={r.membership.tone}>{r.membership.label}</StatusPill></td>
                  </>}
                </tr>))}</tbody>
            </table>
          </div>
          {/* Phone: read-only list (Figma 44:2012) */}
          <ul className="mt-3 flex flex-col gap-2 md:hidden">{shown.map((r) => (
            <li key={r.id} className="rounded-ds-md border border-border-default bg-bg-surface p-4">
              <p className="t-label-m text-text-primary">{r.name}</p>
              <p className="t-caption font-mono text-text-secondary">{r.regId}</p>
              <p className="t-body-s mt-1 text-text-secondary">{r.primaryRole}{r.district ? ` · ${r.district}` : ""}</p>
              {!publicOnly && <div className="mt-2 flex gap-2"><StatusPill tone={r.account === "Active" ? "success" : "error"}>{r.account}</StatusPill><StatusPill tone={r.membership.tone}>{r.membership.label}</StatusPill></div>}
            </li>))}</ul>
          <Pager page={pg} pages={pages} per={PER} href={(p) => qs({ page: String(p) })} />
        </>
      )}
    </>
  );
}
