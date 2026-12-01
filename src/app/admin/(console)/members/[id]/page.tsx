// Figma U3 · Member record — masked data, reveal with reason — Desktop 1440 (23:343)
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { canAct, canSee, level } from "@/lib/admin-roles";
import { accountOf, maskEmail, maskMobileAdmin, membershipOf } from "@/lib/admin-data";
import { registrationId, roleTitle } from "@/lib/bdp";
import { bizCompletion, parseBiz } from "@/lib/business";
import { people } from "@/lib/people";
import { humanAction } from "@/lib/audit-view";
import { AdminHeader, LargeScreenOnly } from "@/design/admin-shell";
import { EmptyState, Icon, StatusPill, cx } from "@/design/ui";
import { resolveDuplicate } from "./actions";
import { RecordActions, RevealRows } from "./RecordClient";

export const metadata = { title: "Member record" };
const TABS = ["overview", "profile", "businesses", "enquiries", "notes", "audit"] as const;

export default async function MemberRecord({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const a = await requireAdmin("members.view", "see");
  if (level(a.adminRole, "members.view") === "public") notFound();
  const { id } = await params;
  const tab = (TABS as readonly string[]).includes((await searchParams).tab ?? "") ? (await searchParams).tab! : "overview";
  const m = await db.member.findUnique({ where: { id } });
  if (!m || m.role !== "member") notFound();
  const data = JSON.parse(m.data || "{}");
  const reg = (data.reg ?? {}) as Record<string, string>;
  const bdp = data.bdp ?? {};
  const [businesses, notes, logs, sent, received, listings] = await Promise.all([
    db.business.findMany({ where: { memberId: id }, orderBy: [{ primary: "desc" }, { createdAt: "asc" }] }),
    db.adminNote.findMany({ where: { memberId: id }, orderBy: { createdAt: "desc" } }),
    db.auditLog.findMany({ where: { OR: [{ target: id }, { target: { contains: id } }, { actorId: id }] }, orderBy: { at: "desc" }, take: 100 }),
    db.contactRequest.groupBy({ by: ["status"], where: { fromId: id }, _count: true }),
    db.contactRequest.groupBy({ by: ["status"], where: { toId: id }, _count: true }),
    db.listing.findMany({ where: { memberId: id }, select: { kind: true, status: true, _count: { select: { replies: true } } } }),
  ]);
  const names = await people([...notes.map((n) => n.authorId), ...logs.map((l) => l.actorId)]);
  const live = businesses.filter((b) => !b.archivedAt);
  const regId = registrationId(m.tempNo, reg.state || reg.addrState || "", m.submittedAt ?? m.createdAt) || m.appRef || "No registration ID";
  const account = accountOf(m.status), membership = membershipOf(m.status);
  const label: Record<string, string> = { overview: "Overview", profile: "Profile", businesses: `Businesses (${live.length})`, enquiries: "Enquiries (metadata)", notes: `Notes${notes.length ? ` (${notes.length})` : ""}`, audit: "Audit" };
  const openDupes = notes.filter((n) => n.kind === "duplicate" && n.open);
  return (
    <LargeScreenOnly>
      <AdminHeader title={m.name} lead={`${regId} · registered ${m.createdAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`}
        actions={<RecordActions memberId={id} suspended={m.status === "HOLD"} canSuspend={canAct(a.adminRole, "members.suspend") && m.status !== "CANCELLED"} canNote={canAct(a.adminRole, "members.view")} />} />
      {openDupes.length > 0 && <div className="mb-4 rounded-ds-md bg-status-warning-bg px-4 py-3 t-body-s text-text-primary"><b>Possible duplicate:</b> {openDupes[0].body}</div>}
      <nav aria-label="Record sections" className="mb-5 flex gap-6 overflow-x-auto border-b border-border-default">
        {TABS.map((t) => <Link key={t} href={`/admin/members/${id}?tab=${t}`} aria-current={t === tab ? "page" : undefined} className={cx("t-label-m -mb-px whitespace-nowrap border-b-2 py-3", t === tab ? "border-action-primary text-text-primary" : "border-transparent text-text-secondary hover:text-text-primary")}>{label[t]}</Link>)}
        {canSee(a.adminRole, "operations") && <Link href={`/admin/m/${id}`} className="t-label-m ml-auto whitespace-nowrap py-3 text-text-accent">Application review →</Link>}
      </nav>

      {tab === "overview" && <>
        <RevealRows memberId={id} canReveal={canAct(a.adminRole, "members.reveal")} rows={[
          { field: "_name", label: "Name", masked: m.name },
          { field: "mobile", label: "Mobile", masked: maskMobileAdmin(m.mobile) },
          { field: "email", label: "Email", masked: maskEmail(m.email) },
          { field: "dob", label: "Date of birth", masked: m.dob ? "•• / •• / ••••" : "—" },
          { field: "address", label: "Residential address", masked: "Hidden" },
          { field: "community", label: "Community", masked: "Hidden — eligibility declaration" },
          { field: "_role", label: "Primary role", masked: bdp.primaryRole ? roleTitle(bdp.primaryRole) : m.profession || "Not chosen yet" },
          { field: "_account", label: "Account status", masked: account },
          { field: "_membership", label: "Membership", masked: `${membership.label}${m.statusNote ? ` — ${m.statusNote}` : ""}` },
        ]} />
        <p className="t-caption mt-4 flex items-center gap-2 text-text-secondary"><Icon name="lock" size={16} />Aadhaar numbers are not collected or shown here. Uploaded documents are reviewed in Application review. Moderation actions are not endorsements.</p>
      </>}

      {tab === "profile" && (
        <dl className="overflow-hidden rounded-ds-md border border-border-default bg-bg-surface">
          {([["Roles", (bdp.roles ?? []).map(roleTitle).join(", ") || "None chosen"], ["Primary role", bdp.primaryRole ? roleTitle(bdp.primaryRole) : "—"], ["Looking for", (bdp.aspirations ?? []).join(", ") || "—"],
            ["State", reg.state || reg.addrState || "—"], ["District", reg.district || "—"], ["Registered as", m.memberType.toLowerCase()],
            ["Networking: offers", (bdp.networking?.offer ?? []).join(", ") || "—"], ["Networking: seeks", (bdp.networking?.seek ?? []).join(", ") || "—"],
            ["Profile visibility", bdp.visibility ?? "default"]] as [string, string][]).map(([k, v]) => (
            <div key={k} className="grid grid-cols-[180px_1fr] gap-4 border-b border-border-subtle px-5 py-3 last:border-0"><dt className="t-body-m text-text-secondary">{k}</dt><dd className="t-body-m text-text-primary">{v}</dd></div>))}
        </dl>
      )}

      {tab === "businesses" && (live.length ? (
        <ul className="flex flex-col gap-3">{live.map((b) => { const d = parseBiz(b.data); const c = bizCompletion(b.name, d); return (
          <li key={b.id} className="flex items-center justify-between gap-4 rounded-ds-md border border-border-default bg-bg-surface px-5 py-4">
            <div><p className="t-h4 text-text-primary">{b.name}{b.primary && <span className="t-caption ml-2 text-text-secondary">Primary</span>}</p><p className="t-body-s text-text-secondary">{(d.categories ?? []).join(" · ") || "No category yet"} · visibility: {b.visibility}</p></div>
            <StatusPill tone={c.pct >= 80 ? "success" : "neutral"}>{c.pct}% complete</StatusPill>
          </li>); })}</ul>
      ) : <EmptyState icon="building" title="No businesses">This member has not added a business.</EmptyState>)}

      {tab === "enquiries" && (
        <div className="grid gap-4 md:grid-cols-3">
          {([["Contact requests sent", sent], ["Contact requests received", received]] as const).map(([t, g]) => (
            <section key={t} className="rounded-ds-md border border-border-default bg-bg-surface p-5"><h2 className="t-h4">{t}</h2>
              <ul className="t-body-s mt-2 text-text-secondary">{g.length ? g.map((x) => <li key={x.status}>{x.status}: {x._count}</li>) : <li>None</li>}</ul></section>))}
          <section className="rounded-ds-md border border-border-default bg-bg-surface p-5"><h2 className="t-h4">Listings posted</h2>
            <ul className="t-body-s mt-2 text-text-secondary">{listings.length ? listings.map((l, i) => <li key={i}>{l.kind.toLowerCase()} · {l.status} · {l._count.replies} replies</li>) : <li>None</li>}</ul></section>
          <p className="t-caption md:col-span-3 text-text-secondary">Metadata only. Message content is never shown in the admin console.</p>
        </div>
      )}

      {tab === "notes" && (notes.length ? (
        <ul className="flex flex-col gap-3">{notes.map((n) => (
          <li key={n.id} className="rounded-ds-md border border-border-default bg-bg-surface px-5 py-4">
            <p className="t-caption text-text-secondary">{n.kind === "duplicate" ? `Duplicate flag · ${n.open ? "open" : "resolved"}` : "Note"} · {names[n.authorId]?.name ?? "Admin"} · {n.createdAt.toLocaleString("en-IN")}</p>
            <p className="t-body-m mt-1 whitespace-pre-wrap text-text-primary">{n.body}</p>
            {n.kind === "duplicate" && n.open && canAct(a.adminRole, "members.suspend") && <form action={resolveDuplicate.bind(null, n.id, id)}><button className="t-label-m mt-2 text-text-accent">Mark resolved</button></form>}
          </li>))}</ul>
      ) : <EmptyState icon="file-text" title="No notes">Internal notes and duplicate flags appear here.</EmptyState>)}

      {tab === "audit" && (logs.length ? (
        <div className="overflow-x-auto rounded-ds-md border border-border-default bg-bg-surface"><table className="t-body-s w-full min-w-[640px]">
          <thead className="t-label-s bg-bg-subtle text-left text-text-secondary"><tr><th className="px-4 py-3 font-medium">Time</th><th className="px-4 py-3 font-medium">Actor</th><th className="px-4 py-3 font-medium">Action</th><th className="px-4 py-3 font-medium">Reason / change</th></tr></thead>
          <tbody>{logs.map((l) => <tr key={l.id} className="border-t border-border-subtle"><td className="whitespace-nowrap px-4 py-3">{l.at.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</td><td className="px-4 py-3">{l.actorId === id ? "Member" : names[l.actorId]?.name ?? "System"}</td><td className="px-4 py-3">{humanAction(l.action)}</td><td className="px-4 py-3">{l.reason}</td></tr>)}</tbody>
        </table></div>
      ) : <EmptyState icon="history" title="No audit entries">Nothing has been recorded for this member yet.</EmptyState>)}
    </LargeScreenOnly>
  );
}
