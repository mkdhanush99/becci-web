// One opportunity. The owner manages it and its responses; other members read, save, respond, contact or report.
// Members who cannot see it (unpublished, active-only, not theirs) get a 404 with no hint that it exists.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { people } from "@/lib/people";
import { day, when } from "@/lib/format";
import { istDate, mayAct } from "@/lib/growth-policy";
import { growthDocs } from "@/lib/growth-server";
import { EDITABLE, LIVE, OPP_CATEGORIES, OPP_STATUS, OPP_TONE, OWNER_MOVES, SOURCE_LABEL, canView, effectiveStatus } from "@/lib/exchange-opportunity";
import { Facts, Section } from "@/design/page-head";
import { Alert, Button, ButtonLink, Card, EmptyState, Icon, StatusPill, TrustNote } from "@/design/ui";
import { contactOwner, toggleSave } from "../actions";
import { DecideForm, OwnerMoves, ReportForm, RespondForm, WithdrawResponse } from "./DetailForms";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Opportunity" };
const RESP: Record<string, ["neutral" | "info" | "success" | "warning" | "error", string]> = { sent: ["info", "Sent"], shortlisted: ["success", "Shortlisted"], declined: ["neutral", "Declined"], withdrawn: ["neutral", "Withdrawn"] };

const DONE: Record<string, [string, string]> = {
  interest: ["Interest sent", "Your interest was sent to the owner. You will get a notification when they reply."],
  proposal: ["Proposal sent", "Your proposal was sent to the owner. You will get a notification when they reply."],
  response_withdrawn: ["Response withdrawn", "The owner no longer sees your response as active."],
  closed: ["Closed", "Closed. Members can no longer respond. Members who responded have been told."],
  withdrawn: ["Withdrawn", "The opportunity is withdrawn. Members who responded have been told."],
};

export default async function OpportunityPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ done?: string }> }) {
  const me = await requireMember();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const o = await db.opportunity.findUnique({ where: { id } });
  if (!o) notFound();
  const mine = await db.opportunityResponse.findUnique({ where: { opportunityId_memberId: { opportunityId: id, memberId: me.id } } });
  const active = mayAct(me);
  if (!canView(o, { id: me.id, active, responded: !!mine })) notFound();
  const owner = o.ownerId === me.id;
  const s = effectiveStatus(o, istDate());
  const live = LIVE.includes(s);
  const [docs, responses, events, saved] = await Promise.all([
    growthDocs("opportunity", id),
    owner ? db.opportunityResponse.findMany({ where: { opportunityId: id }, orderBy: { createdAt: "asc" } }) : Promise.resolve([]),
    owner ? db.opportunityEvent.findMany({ where: { opportunityId: id }, orderBy: { at: "desc" }, take: 30 }) : Promise.resolve([]),
    db.opportunitySave.findUnique({ where: { memberId_opportunityId: { memberId: me.id, opportunityId: id } } }),
  ]);
  const who = await people([o.ownerId, ...responses.map((r) => r.memberId)]);
  const sharedDocs = docs.filter((d) => d.consentAt || owner);
  const moves = OWNER_MOVES[o.status as keyof typeof OWNER_MOVES] ?? [];

  return (
    <main className="flex w-full min-w-0 max-w-[1200px] flex-col gap-8 px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8" data-opportunity={o.ref}>
      <header className="flex flex-col gap-3" data-page-header>
        <Link href="/exchange" className="t-label-m inline-flex min-h-11 w-fit items-center gap-1 text-text-accent hover:underline"><Icon name="arrow-left" size={16} />Opportunity Exchange</Link>
        <div className="flex flex-wrap items-center gap-2">
          <span className="t-label-s rounded-ds-sm bg-bg-accent-soft px-2 py-[2px] text-text-accent">{OPP_CATEGORIES[o.category as keyof typeof OPP_CATEGORIES] ?? o.category}</span>
          <StatusPill tone={o.officialVerified ? "success" : "neutral"}>{SOURCE_LABEL(o)}</StatusPill>
          {(owner || !live) && <span data-opp-status><StatusPill tone={OPP_TONE[s]}>{OPP_STATUS[s]}</StatusPill></span>}
        </div>
        <h1 className="t-h1 max-w-[860px] text-text-primary">{o.title}</h1>
        <p className="t-body-m text-text-secondary">{o.organisation}{who[o.ownerId] && !owner ? ` · published by ${who[o.ownerId].name}` : ""} · {o.ref}</p>
      </header>

      {sp.done === "submitted" && <Alert tone="success" title="Submitted for review">BECCI checks the opportunity and publishes it, or asks you for a clarification. You will get a notification.</Alert>}
      {sp.done === "saved" && <Alert tone="success" title="Draft saved">Submit it for review when it is ready.</Alert>}
      {sp.done && DONE[sp.done] && <div data-done={sp.done}><Alert tone="success" title={DONE[sp.done][0]}>{DONE[sp.done][1]}</Alert></div>}
      {owner && ["info_required", "rejected", "suspended"].includes(o.status) && o.statusNote && (
        <Alert tone={o.status === "info_required" ? "warning" : "error"} title={o.status === "info_required" ? "BECCI asks for a clarification" : o.status === "rejected" ? "Not published" : "Suspended by BECCI"}>{o.statusNote}</Alert>
      )}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-8">
          <Section id="about-h" title="About this opportunity">
            <p className="t-body-m whitespace-pre-line text-text-primary">{o.description || "No description yet."}</p>
            {o.eligibility && <><h3 className="t-label-m text-text-primary">Eligibility</h3><p className="t-body-m whitespace-pre-line text-text-primary">{o.eligibility}</p></>}
          </Section>
          <Section id="facts-h" title="Details">
            <Facts rows={[
              { k: "Required capability", v: o.capability || "—" },
              { k: "Industry", v: o.industry || "—" },
              { k: "Location", v: [o.location, o.district, o.state].filter(Boolean).join(", ") || "—" },
              { k: "Estimated quantity or value", v: o.estimate || "Not stated" },
              { k: "Closing date", v: o.closesOn ? day(o.closesOn) : "—" },
              { k: "Visible to", v: o.visibility === "active" ? "Active members only" : "All BECCI members" },
              { k: "Contact", v: o.contactPref === "message" ? "Responses and BECCI messages" : "Responses on BECCI only" },
              ...(o.source === "external" && o.sourceUrl ? [{ k: "Original source", v: <a href={o.sourceUrl} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-text-accent hover:underline">{o.sourceUrl}</a> }] : []),
              ...(o.officialVerified ? [{ k: "Verified by BECCI", v: o.verifiedNote }] : []),
            ]} />
          </Section>
          {sharedDocs.length > 0 && (
            <Section id="docs-h" title="Supporting documents">
              <ul className="flex flex-col gap-2" data-opp-docs>{sharedDocs.map((d) => <li key={d.id}><a href={`/api/growth-doc/${d.id}`} className="t-body-m inline-flex min-h-11 items-center gap-2 text-text-accent hover:underline"><Icon name="file-text" size={18} />{d.label}</a>{owner && !d.consentAt && <span className="t-caption ml-2 text-text-secondary">(only you can open it)</span>}</li>)}</ul>
            </Section>
          )}

          {owner && (
            <Section id="resp-h" title={`Responses (${responses.filter((r) => r.status !== "withdrawn").length})`} description="Members who expressed interest or sent a proposal. Their contact details stay private; reply here or in BECCI messages.">
              {responses.length === 0 ? <Card><EmptyState icon="message" title="No responses yet">{live ? "Responses appear here as members reply." : "Responses can arrive once BECCI publishes the opportunity."}</EmptyState></Card> : (
                <ul className="flex flex-col gap-3" data-responses>
                  {responses.map((r) => (
                    <li key={r.id} className="flex flex-col gap-3 rounded-ds-lg border border-border-default bg-bg-surface p-4" data-response={r.memberId}>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="t-label-m text-text-primary">{who[r.memberId]?.name ?? "BECCI member"}</span>
                        {who[r.memberId]?.business && <span className="t-caption text-text-secondary">{who[r.memberId].business}</span>}
                        <StatusPill tone={RESP[r.status]?.[0] ?? "neutral"}>{RESP[r.status]?.[1] ?? r.status}</StatusPill>
                        <span className="t-caption text-text-secondary">{r.kind === "proposal" ? "Proposal" : "Interest"} · {when(r.createdAt)}</span>
                      </div>
                      {r.capability && <p className="t-body-s"><span className="font-medium">Can supply:</span> {r.capability}</p>}
                      <p className="t-body-s whitespace-pre-line text-text-primary">{r.message}</p>
                      {(r.quantity || r.timeline) && <p className="t-caption text-text-secondary">{[r.quantity && `Capacity: ${r.quantity}`, r.timeline && `Timeline: ${r.timeline}`].filter(Boolean).join(" · ")}</p>}
                      {["sent", "shortlisted"].includes(r.status) && <DecideForm responseId={r.id} status={r.status} />}
                      {r.status === "shortlisted" && <div className="flex flex-wrap gap-x-6"><Link href={`/messages?to=${r.memberId}`} className="t-label-m inline-flex min-h-11 items-center text-text-accent hover:underline">Message this member</Link><Link href={`/impact/new?opportunity=${r.id}`} className="t-label-m inline-flex min-h-11 items-center text-text-accent hover:underline" data-record-outcome>Record a business outcome</Link></div>}
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          )}
          {owner && (
            <Section id="hist-h" title="History">
              <ol className="t-body-s flex flex-col gap-2 text-text-secondary" data-history>
                {events.map((e) => <li key={e.id}><span className="text-text-primary">{e.to && e.to !== e.from ? OPP_STATUS[e.to as keyof typeof OPP_STATUS] ?? e.to : e.note}</span> · {when(e.at)}{e.to !== e.from && e.note && <span className="block">{e.note}</span>}</li>)}
              </ol>
            </Section>
          )}
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-24 lg:self-start">
          {owner ? (
            <Card className="flex flex-col gap-4 p-5">
              <h2 className="t-h4 text-text-primary">Manage</h2>
              {EDITABLE.includes(o.status as never) && <ButtonLink href={`/exchange/${o.id}/edit`}>{o.status === "draft" ? "Edit and submit" : "Edit and resubmit"}</ButtonLink>}
              {["submitted", "under_review"].includes(o.status) && <p className="t-body-s text-text-secondary">Waiting for BECCI review.</p>}
              {live && active && <ButtonLink href={`/consortiums/new?opportunity=${o.id}`} variant="secondary" iconLeft="users" data-form-consortium>Form a consortium for this</ButtonLink>}
              <OwnerMoves id={o.id} canClose={moves.includes("closed") && live} canWithdraw={moves.includes("withdrawn")} />
            </Card>
          ) : (
            <Card className="flex flex-col gap-4 p-5" data-viewer-panel>
              <form action={toggleSave}><input type="hidden" name="id" value={o.id} /><Button variant="secondary" iconLeft="star" className="w-full" data-save>{saved ? "Saved — remove" : "Save opportunity"}</Button></form>
              {!live ? <p className="t-body-s text-text-secondary">This opportunity is {OPP_STATUS[s].toLowerCase()} and no longer takes responses.</p>
                : !active ? <p className="t-body-s text-text-secondary">Responding is open to active BECCI members.</p>
                : mine && mine.status !== "withdrawn" ? (
                  <div className="flex flex-col gap-3" data-my-response>
                    <p className="t-body-m">Your {mine.kind === "proposal" ? "proposal" : "interest"}: <StatusPill tone={RESP[mine.status]?.[0]}>{RESP[mine.status]?.[1]}</StatusPill></p>
                    {mine.ownerNote && <p className="t-body-s text-text-secondary">Owner&apos;s note: {mine.ownerNote}</p>}
                    {mine.status === "shortlisted" && <Link href={`/impact/new?opportunity=${mine.id}`} className="t-label-m inline-flex min-h-11 w-fit items-center text-text-accent hover:underline" data-record-outcome>Record a business outcome</Link>}
                    {mine.kind === "interest" && mine.status === "sent" && <><h2 className="t-label-m">Follow up with a proposal</h2><RespondForm id={o.id} upgrade /></>}
                    <WithdrawResponse id={o.id} />
                  </div>
                ) : <><h2 className="t-h4 text-text-primary">Respond</h2><RespondForm id={o.id} upgrade={false} /></>}
              {live && active && o.contactPref === "message" && <form action={contactOwner}><input type="hidden" name="id" value={o.id} /><Button variant="ghost" iconLeft="message" className="w-full">Message the owner</Button></form>}
              {live && active && <ButtonLink href={`/consortiums/new?opportunity=${o.id}`} variant="ghost" iconLeft="users" data-form-consortium>Form a consortium for this</ButtonLink>}
              <ReportForm id={o.id} />
            </Card>
          )}
          <TrustNote>BECCI reviewed this listing before publishing it. Unless marked “Officially verified”, BECCI has not verified its details and does not guarantee it. Never pay anyone to receive an opportunity.</TrustNote>
        </aside>
      </div>
    </main>
  );
}
