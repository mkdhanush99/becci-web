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
import { Avatar, ButtonLink, EmptyState, Icon, StatusPill, cx } from "@/design/ui";
import { avatarUrl } from "@/lib/avatar";
import { resolveDuplicate } from "./actions";
import { SchemeTimeline } from "./SchemeTimeline";
import { memberSchemeActivity } from "@/lib/scheme-analytics";
import { STAGE_LABEL, isStage } from "@/lib/scheme-stages";
import { RecordActions, RevealRows } from "./RecordClient";
import { MembershipPanel } from "./MembershipPanel";
import { CertificatePanel } from "./CertificatePanel";
import { OutreachPanel } from "./OutreachPanel";
import { LINK_KINDS, linkOffer, type LinkKind } from "@/lib/membership-pay";
import { CHANNELS, DISCUSSED, RESPONSES } from "@/lib/outreach";
import { BIZ_STATUS } from "@/lib/bizconnect";
import { quoteFor } from "@/lib/fee-waiver-server";
import { METHODS, PURPOSES, istDay, membershipState, termEnd, today } from "@/lib/membership";

/** Term dates are stored as the UTC midnight of the IST day; show them as that day. */
const termDay = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
import { day, when } from "@/lib/format";
import { assertMemberInScope } from "@/lib/jurisdiction-server";
import { CV_STATUS, type CvStatus } from "@/lib/community-verification";

export const metadata = { title: "Member record" };
const TABS = ["overview", "membership", "profile", "businesses", "schemes", "enquiries", "notes", "audit"] as const;

export default async function MemberRecord({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; done?: string; cert?: string }> }) {
  const a = await requireAdmin("members.view", "see", { scoped: true });
  if (level(a.adminRole, "members.view") === "public") notFound();
  const { id } = await params;
  await assertMemberInScope(a, id, "member record");
  const tab = (TABS as readonly string[]).includes((await searchParams).tab ?? "") ? (await searchParams).tab! : "overview";
  const m = await db.member.findUnique({ where: { id }, include: { category: { select: { name: true, fee: true, term: true } } } });
  if (!m || m.role !== "member") notFound();
  const data = JSON.parse(m.data || "{}");
  const reg = (data.reg ?? {}) as Record<string, string>;
  const cv = canSee(a.adminRole, "operations") ? await db.communityVerification.findFirst({ where: { memberId: m.id }, orderBy: { createdAt: "desc" }, select: { ref: true, status: true } }) : null;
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
  const ops = canSee(a.adminRole, "operations");
  const showTab = (t: string) => (t !== "membership" && t !== "schemes") || ops;
  const sa = tab === "schemes" && ops ? await memberSchemeActivity(id) : null;
  const outreach = tab === "membership" && ops ? await (async () => {
    const kinds = await Promise.all((Object.keys(LINK_KINDS) as LinkKind[]).map(async (k) => { const o = await linkOffer(m, k); return "error" in o ? { kind: k, label: LINK_KINDS[k], ok: false, why: o.error, amount: 0 } : { kind: k, label: LINK_KINDS[k], ok: true, why: "", amount: o.amount }; }));
    const [contacts, links, biz] = await Promise.all([
      db.memberContact.findMany({ where: { memberId: id }, orderBy: { createdAt: "desc" }, take: 30 }),
      db.membershipOrder.findMany({ where: { memberId: id, payToken: { not: null } }, orderBy: { createdAt: "desc" }, take: 20 }),
      db.bizConnect.findUnique({ where: { memberId: id }, select: { id: true, status: true, validUntil: true } }),
    ]);
    const who = await people([...contacts.map((c) => c.staffId), ...links.map((l) => l.createdBy)]);
    const at = (d: Date) => d.toLocaleString("en-IN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
    return { kinds, biz,
      contacts: contacts.map((c) => ({ id: c.id, at: at(c.createdAt), by: who[c.staffId]?.name ?? "Staff", channel: CHANNELS[c.channel as keyof typeof CHANNELS] ?? c.channel, discussed: DISCUSSED[c.discussed as keyof typeof DISCUSSED] ?? c.discussed, response: RESPONSES[c.response as keyof typeof RESPONSES] ?? c.response, note: c.note })),
      links: links.map((l) => ({ orderId: l.orderId, label: l.purpose === "upkeep" ? LINK_KINDS.upkeep : l.purpose === "bizconnect" ? LINK_KINDS.bizconnect : `${l.purpose} · ₹${l.fee}`, amount: l.amount, status: l.status, at: at(l.createdAt), by: who[l.createdBy]?.name ?? "Staff" })) };
  })() : null;
  const payments = tab === "membership" && ops ? await db.payment.findMany({ where: { memberId: id }, orderBy: [{ paidOn: "desc" }, { createdAt: "desc" }] }) : [];
  const categories = tab === "membership" && ops && m.status === "APPROVED" ? await db.category.findMany({ select: { id: true, name: true, fee: true }, orderBy: { id: "asc" } }) : [];
  const waiver = tab === "membership" && ops ? await db.feeWaiver.findUnique({ where: { memberId: id } }) : null;
  const quotes = Object.fromEntries(await Promise.all(categories.filter((c) => c.fee > 0).map(async (c) => [c.id, await quoteFor(id, c.id, c.fee)] as const)));
  const ms = membershipState(m);
  const label: Record<string, string> = { membership: "Membership", overview: "Overview", profile: "Profile", businesses: `Businesses (${live.length})`, schemes: "Scheme activity", enquiries: "Enquiries (metadata)", notes: `Notes${notes.length ? ` (${notes.length})` : ""}`, audit: "Audit" };
  const openDupes = notes.filter((n) => n.kind === "duplicate" && n.open);
  return (
    <LargeScreenOnly>
      <AdminHeader title={<span className="flex items-center gap-3"><Avatar name={m.name} src={avatarUrl(m.id, m.data)} size="m" className="!size-12 !text-[16px]" />{m.name}</span>} lead={`${regId} · registered ${day(m.createdAt)}`}
        actions={<div className="flex flex-wrap gap-3">
          {canAct(a.adminRole, "members.edit") && <ButtonLink href={`/admin/members/${id}/edit`} variant="secondary" iconLeft="pencil">Edit details</ButtonLink>}
          {canAct(a.adminRole, "members.delete") && <ButtonLink href={`/admin/members/${id}/delete`} variant="ghost" iconLeft="trash">Delete account</ButtonLink>}
          <RecordActions memberId={id} suspended={m.status === "HOLD"} canSuspend={canAct(a.adminRole, "members.suspend") && m.status !== "CANCELLED"} canNote={canAct(a.adminRole, "members.view")} />
        </div>} />
      {(await searchParams).done === "edited" && <div role="status" className="mb-4 rounded-ds-md bg-status-success-bg px-4 py-3 t-body-s text-text-primary">Details saved. The change and your reason are in the audit log, and the member has been notified.</div>}
      {openDupes.length > 0 && <div className="mb-4 rounded-ds-md bg-status-warning-bg px-4 py-3 t-body-s text-text-primary"><b>Possible duplicate:</b> {openDupes[0].body}</div>}
      <nav aria-label="Record sections" className="mb-5 flex gap-6 overflow-x-auto border-b border-border-default">
        {TABS.filter(showTab).map((t) => <Link key={t} href={`/admin/members/${id}?tab=${t}`} aria-current={t === tab ? "page" : undefined} className={cx("t-label-m -mb-px whitespace-nowrap border-b-2 py-3", t === tab ? "border-action-primary text-text-primary" : "border-transparent text-text-secondary hover:text-text-primary")}>{label[t]}</Link>)}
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
          { field: "disability", label: "Disability status", masked: data.sensitive?.disability ? "Hidden — sensitive, consent-based" : "Not answered" },
          { field: "_role", label: "Primary role", masked: bdp.primaryRole ? roleTitle(bdp.primaryRole) : m.profession || "Not chosen yet" },
          { field: "_account", label: "Account status", masked: account },
          { field: "_membership", label: "Membership", masked: `${membership.label}${m.statusNote ? ` — ${m.statusNote}` : ""}` },
        ]} />
        <p className="t-caption mt-4 flex items-center gap-2 text-text-secondary"><Icon name="lock" size={16} />Aadhaar numbers are not collected or shown here. Uploaded documents are reviewed in Application review. Moderation actions are not endorsements.</p>
      </>}

      {tab === "membership" && ops && (
        <div className="flex flex-col gap-8">
          {(await searchParams).done === "activated" && ms.active && <div role="status" className="rounded-ds-md bg-status-success-bg px-4 py-3 t-body-s text-text-primary">Membership activated: {ms.category}, membership number {ms.memberNo}. The member has been emailed their welcome letter. The certificate is issued and emailed once the payment is confirmed (see Certificate below).</div>}
          <dl className="grid overflow-hidden rounded-ds-md border border-border-default bg-border-default gap-px sm:grid-cols-3 xl:grid-cols-6">
            {([["Status", membership.label], ["Category", ms.category ? `${ms.category}${ms.fee ? ` · ₹${ms.fee.toLocaleString("en-IN")}${ms.lifetime ? " once · lifetime" : " a year"}` : " · no fee"}` : "Not chosen"], ["Membership no.", ms.memberNo ?? "Not issued"],
              ["Member since", ms.memberSince ? day(ms.memberSince) : "—"], ["Valid from", ms.validFrom ? termDay(ms.validFrom) : "Not set"],
              ["Valid until", ms.lifetime ? "Lifetime" : ms.validUntil ? `${termDay(ms.validUntil)}${ms.daysLeft !== null && ms.active ? ` · ${ms.daysLeft < 0 ? "ended" : `${ms.daysLeft} days left`}` : ""}` : "Not set"]] as [string, string][]).map(([k, v]) => (
              <div key={k} className="flex flex-col gap-1 bg-bg-surface px-4 py-3"><dt className="t-caption text-text-secondary">{k}</dt><dd className="t-body-m text-text-primary" data-testid={`ms-${k}`}>{v}</dd></div>))}
          </dl>
          {ms.due && <div className="rounded-ds-md bg-status-warning-bg px-4 py-3 t-body-s text-text-primary">Renewal due: the term ends in {ms.daysLeft} days.</div>}
          {outreach?.biz && <p className="t-body-s rounded-ds-md border border-border-default px-4 py-3 text-text-primary">Biz Connect: {BIZ_STATUS[outreach.biz.status]}{outreach.biz.validUntil ? ` · until ${termDay(outreach.biz.validUntil)}` : ""} · <Link href={`/admin/biz-connect/${outreach.biz.id}`} className="text-text-accent underline">Open application</Link></p>}
          {outreach && canAct(a.adminRole, "operations") && <OutreachPanel memberId={id} name={m.name} mobile={m.mobile} email={m.email} kinds={outreach.kinds} contacts={outreach.contacts} links={outreach.links} />}
          <CertificatePanel memberId={id} adminRole={a.adminRole} status={m.status} validUntil={m.validUntil} msg={(await searchParams).cert} />
          <MembershipPanel memberId={id} canActivate={canAct(a.adminRole, "operations") && m.status === "APPROVED"} categories={categories} quotes={quotes} waiver={waiver && { originalFee: waiver.originalFee, waived: waiver.waived, payable: waiver.payable, source: waiver.source, policyVersion: waiver.policyVersion, reason: waiver.reason }} canPay={canAct(a.adminRole, "operations")} canRenew={canAct(a.adminRole, "operations") && ["ACTIVE", "EXPIRED"].includes(m.status)}
            today={istDay(today())} defaultFrom={ms.validFrom ? istDay(ms.validFrom) : istDay(today())} defaultUntil={ms.validUntil ? istDay(ms.validUntil) : istDay(termEnd(today()))}
            methods={METHODS} purposes={PURPOSES}
            payments={payments.map((p) => ({ id: p.id, receiptNo: p.receiptNo, amount: p.amount, method: p.method, reference: p.reference, purpose: p.purpose, paidOn: termDay(p.paidOn),
              period: p.periodFrom && p.periodTo ? `${termDay(p.periodFrom)} to ${termDay(p.periodTo)}` : null, voided: p.voidedAt ? `${day(p.voidedAt)}: ${p.voidReason}` : null }))} />
        </div>
      )}

      {tab === "profile" && (
        <dl className="overflow-hidden rounded-ds-md border border-border-default bg-bg-surface">
          {([["Roles", (bdp.roles ?? []).map(roleTitle).join(", ") || "None chosen"], ["MSME (self-declared)", reg.msme ? ((reg.msme as unknown as { status: string; udyam?: string; enterpriseCategory?: string }).status === "Yes" ? `Yes · ${(reg.msme as unknown as { udyam: string }).udyam} · ${(reg.msme as unknown as { enterpriseCategory: string }).enterpriseCategory} · not verified` : "No") : "Not asked"], ["Community verification", cv ? `${CV_STATUS[cv.status as CvStatus]} · ${cv.ref}` : "No certificate submitted"], ["Primary role", bdp.primaryRole ? roleTitle(bdp.primaryRole) : "—"], ["Looking for", (bdp.aspirations ?? []).join(", ") || "—"],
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

      {tab === "schemes" && sa && (
        <div className="flex flex-col gap-6" data-scheme-activity>
          <dl className="grid gap-px overflow-hidden rounded-ds-md border border-border-default bg-border-default sm:grid-cols-4 xl:grid-cols-8">
            {([["Schemes viewed", sa.counts.viewed], ["Views", sa.counts.views], ["Saved", sa.counts.saved], ["Eligibility checks", sa.counts.eligibility],
              ["Apply clicks", sa.counts.applyClicks], ["Redirects", sa.counts.redirects], ["Member-confirmed submissions", sa.counts.memberConfirmed], ["Confirmed outcomes", sa.counts.confirmedOutcomes]] as [string, number][]).map(([k, v]) => (
              <div key={k} className="flex flex-col gap-1 bg-bg-surface px-4 py-3"><dt className="t-caption text-text-secondary">{k}</dt><dd className="t-h3 tabular-nums text-text-primary" data-sa={k}>{v}</dd></div>))}
          </dl>
          <section>
            <h2 className="t-h4 mb-2 text-text-primary">Applications</h2>
            {sa.applications.length ? (
              <div className="overflow-x-auto rounded-ds-md border border-border-default bg-bg-surface"><table className="t-body-s w-full min-w-[720px]">
                <thead className="t-label-s bg-bg-subtle text-left text-text-secondary"><tr><th className="px-4 py-3 font-medium">Scheme</th><th className="px-4 py-3 font-medium">Stage</th><th className="px-4 py-3 font-medium">Confirmed by</th><th className="px-4 py-3 font-medium">Reference</th><th className="px-4 py-3 font-medium">Updated</th><th className="px-4 py-3 font-medium">History</th></tr></thead>
                <tbody>{sa.applications.map((ap) => (
                  <tr key={ap.id} className="border-t border-border-subtle align-top" data-app-stage={ap.stage}>
                    <td className="px-4 py-3">{ap.scheme}</td>
                    <td className="px-4 py-3"><StatusPill tone={ap.stage === "approved" ? "success" : ap.stage === "rejected" ? "error" : ["submitted", "under_review"].includes(ap.stage) ? "info" : "neutral"}>{isStage(ap.stage) ? STAGE_LABEL[ap.stage] : ap.stage}</StatusPill></td>
                    <td className="px-4 py-3">{ap.stage === "approved" || ap.stage === "rejected" ? (ap.outcomeSource || "—") : ap.submittedSource || "Not confirmed"}</td>
                    <td className="px-4 py-3">{ap.reference || "—"}</td>
                    <td className="whitespace-nowrap px-4 py-3">{when(new Date(ap.updatedAt))}</td>
                    <td className="px-4 py-3"><details><summary className="t-caption cursor-pointer text-text-accent">{ap.logs.length} changes</summary>
                      <ul className="t-caption mt-1 flex flex-col gap-1 text-text-secondary">{ap.logs.map((l, i) => <li key={i}>{when(new Date(l.at))}: {l.from ? `${isStage(l.from) ? STAGE_LABEL[l.from] : l.from} → ` : ""}{isStage(l.to) ? STAGE_LABEL[l.to] : l.to} · {l.by}{l.reason ? ` · ${l.reason}` : ""}</li>)}</ul></details></td>
                  </tr>))}</tbody>
              </table></div>
            ) : <p className="t-body-s text-text-secondary">No scheme applications yet.</p>}
          </section>
          <section>
            <h2 className="t-h4 mb-3 text-text-primary">Timeline</h2>
            {sa.timeline.length ? <SchemeTimeline rows={sa.timeline} /> : <EmptyState icon="history" title="No scheme activity">This member has not viewed, saved or applied to any scheme yet.</EmptyState>}
            <p className="t-caption mt-3 text-text-tertiary">Latest 300 events. No IP address or browser details are recorded, only a device category.</p>
          </section>
        </div>
      )}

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
            <p className="t-caption text-text-secondary">{n.kind === "duplicate" ? `Duplicate flag · ${n.open ? "open" : "resolved"}` : "Note"} · {names[n.authorId]?.name ?? "Admin"} · {when(n.createdAt)}</p>
            <p className="t-body-m mt-1 whitespace-pre-wrap text-text-primary">{n.body}</p>
            {n.kind === "duplicate" && n.open && canAct(a.adminRole, "members.suspend") && <form action={resolveDuplicate.bind(null, n.id, id)}><button className="t-label-m mt-2 text-text-accent">Mark resolved</button></form>}
          </li>))}</ul>
      ) : <EmptyState icon="file-text" title="No notes">Internal notes and duplicate flags appear here.</EmptyState>)}

      {tab === "audit" && (logs.length ? (
        <div className="overflow-x-auto rounded-ds-md border border-border-default bg-bg-surface"><table className="t-body-s w-full min-w-[640px]">
          <thead className="t-label-s bg-bg-subtle text-left text-text-secondary"><tr><th className="px-4 py-3 font-medium">Time</th><th className="px-4 py-3 font-medium">Actor</th><th className="px-4 py-3 font-medium">Action</th><th className="px-4 py-3 font-medium">Reason / change</th></tr></thead>
          <tbody>{logs.map((l) => <tr key={l.id} className="border-t border-border-subtle"><td className="whitespace-nowrap px-4 py-3">{when(l.at)}</td><td className="px-4 py-3">{l.actorId === id ? "Member" : names[l.actorId]?.name ?? "System"}</td><td className="px-4 py-3">{humanAction(l.action)}</td><td className="px-4 py-3">{l.reason}</td></tr>)}</tbody>
        </table></div>
      ) : <EmptyState icon="history" title="No audit entries">Nothing has been recorded for this member yet.</EmptyState>)}
    </LargeScreenOnly>
  );
}
