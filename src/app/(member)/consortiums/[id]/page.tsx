// One consortium: purpose, participants and roles, lead tools, invitations, requests, documents and history.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { people } from "@/lib/people";
import { when } from "@/lib/format";
import { mayAct } from "@/lib/growth-policy";
import { growthDocs } from "@/lib/growth-server";
import { parseBiz } from "@/lib/business";
import { CON_STATUS, CON_TONE, LEAD_LABEL, LEAD_MOVES, NO_COMMITMENT, PART_STATUS, RECRUITING, canSeeConsortium, parseCaps, type ConStatus, type PartStatus } from "@/lib/consortium";
import { Facts, Section } from "@/design/page-head";
import { Alert, ButtonLink, Card, EmptyState, Icon, StatusPill, TrustNote, inputClass } from "@/design/ui";
import { AnswerInvite, DecideRequest, DocsForm, InviteForm, JoinForm, LeadMoves, LeaveForm, ReportForm, RoleForm } from "./ConForms";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Consortium" };

const DONE: Record<string, [string, string]> = {
  created: ["Draft saved", "Open it for participants when you are ready. You can invite members now."],
  opened: ["Consortium created", "It is open for participants. Invite members below."],
  saved: ["Changes saved", ""],
  invited: ["Invitation sent", "The member is notified and can accept or decline."],
  joined: ["You joined", "You are now a participant. The lead is notified."],
  declined: ["Invitation declined", "The lead is notified."],
  requested: ["Request sent", "The lead is notified and can accept or decline."],
  request_accepted: ["Request accepted", "The member is now a participant."],
  request_declined: ["Request declined", "The member is notified."],
  role_saved: ["Role saved", "The participant is notified."],
  removed: ["Participant removed", "They are notified."],
  left: ["You left the consortium", "The lead is notified."],
  doc_shared: ["Document shared", "Accepted participants can open it."],
  reported: ["Report sent", "BECCI moderators will review it."],
  status_open: ["Open for participants", ""], status_forming: ["Formation in progress", ""], status_formed: ["Consortium formed", "Participants are notified."],
  status_completed: ["Consortium completed", "You can now record the business outcome in the Impact Ledger."], status_cancelled: ["Consortium cancelled", "Participants are notified."],
};
const MOVE_BODY: Partial<Record<ConStatus, string>> = {
  open: "Members can find it and ask to join (if visible to members), and invitations can be accepted.",
  forming: "Shows participants that you are agreeing roles. You can still invite and accept members.",
  formed: "Recruitment closes. Pending invitations and requests can no longer be accepted.",
  completed: "Marks the work as finished. It cannot be reopened.",
  cancelled: "Ends the consortium for everyone. It cannot be reopened.",
};
const PART_TONE: Record<string, "neutral" | "info" | "success" | "warning"> = { invited: "info", requested: "warning", accepted: "success", declined: "neutral", left: "neutral", removed: "neutral" };

export default async function ConsortiumPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ done?: string; find?: string }> }) {
  const me = await requireMember();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const c = await db.consortium.findUnique({ where: { id } });
  if (!c) notFound();
  const active = mayAct(me);
  const part = await db.consortiumMember.findUnique({ where: { consortiumId_memberId: { consortiumId: c.id, memberId: me.id } } });
  if (!canSeeConsortium(c, { id: me.id, active, part })) notFound();
  const lead = c.leadId === me.id;
  const isPart = part?.status === "accepted";
  const status = c.status as ConStatus;
  const recruiting = RECRUITING.includes(status);
  const parts = await db.consortiumMember.findMany({ where: { consortiumId: c.id }, orderBy: { createdAt: "asc" } });
  // Non-participants see only accepted participants; the lead and participants also see invitations and requests.
  const shown = parts.filter((p) => p.status === "accepted" || ((lead || isPart) && ["invited", "requested"].includes(p.status)) || (lead && p.status === "declined"));
  const who = await people(parts.map((p) => p.memberId).concat(c.leadId));
  const bizIds = parts.map((p) => p.businessId).filter(Boolean) as string[];
  const bizName = Object.fromEntries((await db.business.findMany({ where: { id: { in: bizIds } }, select: { id: true, name: true } })).map((b) => [b.id, b.name]));
  const [docs, events, opp, myBiz] = await Promise.all([
    isPart || lead ? growthDocs("consortium", c.id) : Promise.resolve([]),
    isPart || lead ? db.consortiumEvent.findMany({ where: { consortiumId: c.id }, orderBy: { at: "desc" }, take: 40 }) : Promise.resolve([]),
    c.opportunityId ? db.opportunity.findUnique({ where: { id: c.opportunityId }, select: { id: true, ref: true, title: true } }) : Promise.resolve(null),
    part?.status === "invited" ? db.business.findMany({ where: { memberId: me.id, archivedAt: null }, select: { id: true, name: true }, orderBy: { primary: "desc" } }) : Promise.resolve([]),
  ]);
  const eventWho = await people(events.map((e) => e.actorId));
  const docsShown = docs.filter((d) => d.consentAt || d.uploadedBy === me.id);

  // Lead's member-business search: active members' current businesses, by business or member name, sector or description.
  const find = lead && recruiting ? (sp.find ?? "").trim().slice(0, 60) : "";
  const taken = new Set(parts.filter((p) => !["declined", "left"].includes(p.status)).map((p) => p.memberId));
  let found: { id: string; name: string; data: string; memberId: string; member: { name: string; district: string; state: string } }[] = [];
  if (find.length >= 2) {
    const byName = await db.member.findMany({ where: { status: "ACTIVE", role: "member", name: { contains: find } }, select: { id: true }, take: 50 });
    const bs = await db.business.findMany({ where: { archivedAt: null, OR: [{ name: { contains: find } }, { memberId: { in: byName.map((x) => x.id) } }] }, select: { id: true, name: true, data: true, memberId: true }, take: 40 });
    const ms = Object.fromEntries((await db.member.findMany({ where: { id: { in: bs.map((b) => b.memberId) }, status: "ACTIVE", role: "member" }, select: { id: true, name: true, district: true, state: true } })).map((x) => [x.id, x]));
    found = bs.filter((b) => ms[b.memberId] && !taken.has(b.memberId)).slice(0, 12).map((b) => ({ ...b, member: ms[b.memberId] }));
  }

  const moves = lead ? (LEAD_MOVES[status] ?? []).map((to) => ({ to, label: LEAD_LABEL[to] ?? to, danger: to === "cancelled", body: MOVE_BODY[to] ?? "" })) : [];
  const caps = parseCaps(c.capabilities);

  return (
    <main className="flex w-full min-w-0 max-w-[1200px] flex-col gap-8 px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8" data-consortium={c.ref}>
      <header className="flex flex-col gap-3" data-page-header>
        <Link href="/consortiums" className="t-label-m inline-flex min-h-11 w-fit items-center gap-1 text-text-accent hover:underline"><Icon name="arrow-left" size={16} />Consortiums</Link>
        <div className="flex flex-wrap items-center gap-2">
          <span data-con-status><StatusPill tone={CON_TONE[status]}>{CON_STATUS[status]}</StatusPill></span>
          <span className="t-caption text-text-secondary">{c.visibility === "open" ? "Visible to active members" : "Invitation only"}</span>
        </div>
        <h1 className="t-h1 max-w-[860px] text-text-primary">{c.name}</h1>
        <p className="t-body-m text-text-secondary">Led by {lead ? "you" : who[c.leadId]?.name ?? "a BECCI member"} · {c.ref}</p>
      </header>

      {sp.done && DONE[sp.done] && <div data-done={sp.done}><Alert tone="success" title={DONE[sp.done][0]}>{DONE[sp.done][1]}</Alert></div>}
      {status === "suspended" && <Alert tone="error" title="Suspended by BECCI">{c.statusNote || "BECCI suspended this consortium while it is reviewed."}</Alert>}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-8">
          <Section id="purpose-h" title="Purpose">
            <p className="t-body-m whitespace-pre-line text-text-primary">{c.purpose}</p>
          </Section>
          <Section id="facts-h" title="Details">
            <Facts rows={[
              { k: "Required capabilities", v: caps.length ? <ul className="flex flex-wrap gap-1.5">{caps.map((x) => <li key={x} className="rounded-full border border-border-default px-2.5 py-0.5">{x}</li>)}</ul> : "—" },
              { k: "Geographic coverage", v: c.coverage || "—" },
              { k: "Expected timeline", v: c.timeline || "—" },
              ...(opp ? [{ k: "Exchange opportunity", v: <Link href={`/exchange/${opp.id}`} className="text-text-accent hover:underline" data-con-opp>{opp.ref} · {opp.title}</Link> }] : []),
            ]} />
          </Section>

          <Section id="parts-h" title={`Participants (${parts.filter((p) => p.status === "accepted").length})`} description="Contact details stay private. Participants talk through BECCI messages.">
            <ul className="flex flex-col gap-3" data-participants>
              {shown.map((p) => (
                <li key={p.id} className="flex flex-col gap-2 rounded-ds-lg border border-border-default bg-bg-surface p-4" data-part={p.memberId}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="t-label-m text-text-primary">{p.memberId === me.id ? "You" : who[p.memberId]?.name ?? "BECCI member"}</span>
                    {p.businessId && bizName[p.businessId] && <span className="t-caption text-text-secondary">{bizName[p.businessId]}</span>}
                    <StatusPill tone={PART_TONE[p.status] ?? "neutral"}>{PART_STATUS[p.status as PartStatus] ?? p.status}</StatusPill>
                  </div>
                  {(p.role || p.responsibility) && <p className="t-body-s text-text-primary" data-part-role><span className="font-medium">{p.role || "Role not set"}</span>{p.responsibility && <span className="text-text-secondary"> · {p.responsibility}</span>}</p>}
                  {p.status === "requested" && p.contribution && <p className="t-body-s text-text-secondary">Can contribute: {p.contribution}</p>}
                  {lead && p.message && p.status === "requested" && <p className="t-body-s text-text-secondary">Note: {p.message}</p>}
                  {lead && p.status === "requested" && recruiting && <DecideRequest partId={p.id} />}
                  {lead && p.memberId !== me.id && ["accepted", "invited"].includes(p.status) && !["completed", "cancelled", "suspended"].includes(status) && <RoleForm partId={p.id} role={p.role} responsibility={p.responsibility} canRemove={recruiting} />}
                  {(lead || isPart) && p.status === "accepted" && p.memberId !== me.id && active && <Link href={`/messages?to=${p.memberId}`} className="t-label-m min-h-11 w-fit text-text-accent hover:underline">Message</Link>}
                </li>
              ))}
            </ul>
          </Section>

          {lead && recruiting && (
            <Section id="find-h" title="Invite member businesses" description="Search active BECCI members by business or member name. Invitations are notifications; nobody's contact details are shared.">
              <form action={`/consortiums/${c.id}`} className="flex flex-wrap gap-2" role="search" data-find-form>
                <label htmlFor="find" className="sr-only">Search member businesses</label>
                <input id="find" name="find" defaultValue={find} placeholder="For example: cold storage, Ravi, Spices" className={inputClass(false) + " min-w-0 flex-1"} />
                <button className="t-label-m min-h-11 rounded-ds-md border border-border-default px-4 hover:bg-bg-subtle">Search</button>
              </form>
              {find.length >= 2 && (found.length === 0 ? <p className="t-body-s text-text-secondary" data-find-empty>No active member businesses match “{find}”.</p> : (
                <ul className="grid gap-3 md:grid-cols-2" data-find-results>
                  {found.map((b) => { const d = parseBiz(b.data); return (
                    <li key={b.id} className="flex flex-col gap-3 rounded-ds-lg border border-border-default bg-bg-surface p-4" data-find={b.memberId}>
                      <div><p className="t-label-m text-text-primary">{b.name}</p><p className="t-caption text-text-secondary">{b.member.name}{b.member.district || b.member.state ? ` · ${[b.member.district, b.member.state].filter(Boolean).join(", ")}` : ""}</p></div>
                      {d.shortDesc && <p className="t-body-s line-clamp-2 text-text-secondary">{d.shortDesc}</p>}
                      <details><summary className="t-label-m min-h-11 cursor-pointer text-text-accent">Invite {b.member.name}</summary><div className="pt-3"><InviteForm id={c.id} memberId={b.memberId} name={b.member.name} /></div></details>
                    </li>); })}
                </ul>
              ))}
            </Section>
          )}

          {(lead || isPart) && (
            <Section id="docs-h" title="Shared documents" description="Only accepted participants can open documents shared with consent.">
              {docsShown.length === 0 ? <p className="t-body-s text-text-secondary">No documents shared yet.</p> : (
                <ul className="flex flex-col gap-2" data-con-docs>{docsShown.map((d) => <li key={d.id}><a href={`/api/growth-doc/${d.id}`} className="t-body-m inline-flex min-h-11 items-center gap-2 text-text-accent hover:underline"><Icon name="file-text" size={18} />{d.label}</a><span className="t-caption ml-2 text-text-secondary">{who[d.uploadedBy]?.name ?? ""}</span></li>)}</ul>
              )}
              {active && !["completed", "cancelled", "suspended"].includes(status) && <DocsForm id={c.id} />}
            </Section>
          )}

          {(lead || isPart) && (
            <Section id="hist-h" title="History">
              <ol className="t-body-s flex flex-col gap-2 text-text-secondary" data-con-history>
                {events.map((e) => <li key={e.id}><span className="text-text-primary">{e.action.startsWith("status:") ? CON_STATUS[e.action.slice(7) as ConStatus] ?? e.action : e.action.charAt(0).toUpperCase() + e.action.slice(1)}</span> · {eventWho[e.actorId]?.name ?? "BECCI"} · {when(e.at)}{e.action.startsWith("status:") && e.note && <span className="block">{e.note}</span>}</li>)}
              </ol>
            </Section>
          )}
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-24 lg:self-start">
          {lead ? (
            <Card className="flex flex-col gap-4 p-5" data-lead-panel>
              <h2 className="t-h4 text-text-primary">Manage</h2>
              {recruiting && <ButtonLink href={`/consortiums/${c.id}/edit`} variant="secondary">Edit details</ButtonLink>}
              <LeadMoves id={c.id} moves={moves} />
              {status === "completed" && <ButtonLink href={`/impact/new?consortium=${c.id}`} iconLeft="award">Record the outcome</ButtonLink>}
            </Card>
          ) : (
            <Card className="flex flex-col gap-4 p-5" data-viewer-panel>
              {part?.status === "invited" ? (
                <>
                  <h2 className="t-h4 text-text-primary">You are invited</h2>
                  {part.role && <p className="t-body-s">Proposed role: <span className="font-medium">{part.role}</span></p>}
                  {part.message && <p className="t-body-s whitespace-pre-line text-text-secondary">{part.message}</p>}
                  {!recruiting ? <p className="t-body-s text-text-secondary">This consortium is no longer taking participants.</p> : !active ? <p className="t-body-s text-text-secondary">You can accept once your membership is active.</p> : <AnswerInvite id={c.id} businesses={myBiz} notice={NO_COMMITMENT} />}
                </>
              ) : part?.status === "requested" ? (
                <p className="t-body-m" data-my-request>Your request to join is waiting for the lead.</p>
              ) : isPart ? (
                <>
                  <p className="t-body-m">You are a participant{part.role ? ` · ${part.role}` : ""}.</p>
                  {!["completed", "cancelled"].includes(status) && <LeaveForm id={c.id} />}
                  {status === "completed" && <ButtonLink href={`/impact/new?consortium=${c.id}`} iconLeft="award">Record the outcome</ButtonLink>}
                </>
              ) : part?.status === "left" ? (
                <p className="t-body-s text-text-secondary">You left this consortium.</p>
              ) : part?.status === "removed" ? (
                <p className="t-body-s text-text-secondary" data-removed>The lead removed you from this consortium.</p>
              ) : c.visibility === "open" && ["open", "forming"].includes(status) && active ? (
                <><h2 className="t-h4 text-text-primary">Ask to join</h2><JoinForm id={c.id} notice={NO_COMMITMENT} /></>
              ) : <p className="t-body-s text-text-secondary">This consortium is not taking requests.</p>}
              <ReportForm id={c.id} />
            </Card>
          )}
          <TrustNote>{NO_COMMITMENT}</TrustNote>
        </aside>
      </div>
      {lead && parts.length <= 1 && recruiting && <Card className="p-2"><EmptyState icon="users" title="No other participants yet">Search above to invite member businesses{c.visibility === "open" ? ", or wait for members to ask to join" : ""}.</EmptyState></Card>}
    </main>
  );
}
