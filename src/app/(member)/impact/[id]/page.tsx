// One outcome for its owner: details, link, evidence, verification status and history.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { day, when } from "@/lib/format";
import { inr } from "@/lib/growth-policy";
import { growthDocs } from "@/lib/growth-server";
import { EDITABLE, OUT_SOURCES, OUT_STATUS, OUT_TONE, OUT_TYPES, OWNER_MOVES, type OutStatus } from "@/lib/impact";
import { Facts, Section } from "@/design/page-head";
import { Alert, ButtonLink, Card, Icon, StatusPill, TrustNote } from "@/design/ui";
import { WithdrawOutcome } from "./WithdrawOutcome";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Outcome" };

const DONE: Record<string, [string, string]> = {
  submitted: ["Submitted for verification", "BECCI checks the evidence and verifies the outcome, or asks you for a clarification. You will get a notification."],
  saved: ["Draft saved", "It stays self-reported until you submit it for verification."],
  withdrawn: ["Outcome withdrawn", "It no longer counts and its linked transaction can be recorded again."],
};
const LINK_HREF: Record<string, (ref: string) => string> = { referral: () => "/referrals", enquiry: () => "/enquiries", opportunity: () => "/exchange?tab=responses", consortium: (r) => `/consortiums/${r}` };

export default async function OutcomePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ done?: string }> }) {
  const me = await requireMember();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const o = await db.businessOutcome.findUnique({ where: { id } });
  if (!o || o.memberId !== me.id) notFound();
  const [links, docs, events] = await Promise.all([db.outcomeLink.findMany({ where: { outcomeId: o.id } }), growthDocs("outcome", o.id), db.outcomeEvent.findMany({ where: { outcomeId: o.id }, orderBy: { at: "desc" } })]);
  const s = o.status as OutStatus;
  return (
    <main className="flex w-full min-w-0 max-w-[1200px] flex-col gap-8 px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8" data-outcome-page={o.ref}>
      <header className="flex flex-col gap-3" data-page-header>
        <Link href="/impact" className="t-label-m inline-flex min-h-11 w-fit items-center gap-1 text-text-accent hover:underline"><Icon name="arrow-left" size={16} />Impact Ledger</Link>
        <div className="flex flex-wrap items-center gap-2"><span data-out-status><StatusPill tone={OUT_TONE[s]}>{OUT_STATUS[s]}</StatusPill></span><span className="t-caption text-text-secondary">{OUT_TYPES[o.type as keyof typeof OUT_TYPES]}</span></div>
        <h1 className="t-h1 max-w-[860px] text-text-primary">{o.title}</h1>
        <p className="t-body-m text-text-secondary">{o.ref}</p>
      </header>
      {sp.done && DONE[sp.done] && <div data-done={sp.done}><Alert tone="success" title={DONE[sp.done][0]}>{DONE[sp.done][1]}</Alert></div>}
      {s === "info_required" && <Alert tone="warning" title="BECCI asks for a clarification">{o.reviewNote}</Alert>}
      {s === "rejected" && <Alert tone="error" title="Not verified">{o.reviewNote}</Alert>}
      {s === "verified" && <div data-verified><Alert tone="success" title={`Verified by BECCI: ${inr(o.verifiedValue)}${o.verifiedJobs ? `, ${o.verifiedJobs} jobs` : ""}`}>{o.reviewNote}</Alert></div>}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-8">
          <Section id="what-h" title="What happened"><p className="t-body-m whitespace-pre-line">{o.details || "Not described yet."}</p></Section>
          <Section id="facts-h" title="Details">
            <Facts rows={[
              { k: "Date", v: o.outcomeDate ? day(new Date(o.outcomeDate)) : "—" },
              { k: "Came from", v: OUT_SOURCES[o.source as keyof typeof OUT_SOURCES] },
              ...links.map((l, i) => ({ k: i === 0 ? "Linked transaction" : `Also linked (${i})`, v: <Link href={LINK_HREF[l.kind]?.(l.ref) ?? "#"} className="text-text-accent hover:underline" data-out-link>{l.label}</Link> })),
              { k: "Other business", v: o.counterparty || "—" },
              { k: "Business value (self-reported)", v: inr(o.value) },
              { k: "Jobs created (self-reported)", v: String(o.jobs) },
              { k: "New customers (self-reported)", v: String(o.customers) },
              ...(o.evidenceNote ? [{ k: "Evidence described", v: o.evidenceNote }] : []),
            ]} />
          </Section>
          <Section id="ev-h" title="Evidence" description="Only you and BECCI reviewers can open these files.">
            {docs.length ? <ul className="flex flex-col gap-2" data-out-docs>{docs.map((d) => <li key={d.id}><a href={`/api/growth-doc/${d.id}`} className="t-body-m inline-flex min-h-11 items-center gap-2 text-text-accent hover:underline"><Icon name="file-text" size={18} />{d.label}</a></li>)}</ul> : <p className="t-body-s text-text-secondary">No files attached.</p>}
          </Section>
          <Section id="hist-h" title="History">
            <ol className="t-body-s flex flex-col gap-2 text-text-secondary" data-out-history>{events.map((e) => <li key={e.id}><span className="text-text-primary">{e.to !== e.from ? OUT_STATUS[e.to as OutStatus] ?? e.to : e.note}</span> · {when(e.at)}{e.to !== e.from && e.note && <span className="block">{e.note}</span>}</li>)}</ol>
          </Section>
        </div>
        <aside className="flex flex-col gap-4 lg:sticky lg:top-24 lg:self-start">
          <Card className="flex flex-col gap-4 p-5">
            <h2 className="t-h4">Manage</h2>
            {EDITABLE.includes(s) && <ButtonLink href={`/impact/${o.id}/edit`}>{s === "draft" ? "Edit and submit" : "Edit and resubmit"}</ButtonLink>}
            {["submitted", "under_review"].includes(s) && <p className="t-body-s text-text-secondary">Waiting for BECCI verification.</p>}
            {OWNER_MOVES[s]?.includes("withdrawn") && <WithdrawOutcome id={o.id} />}
            {!EDITABLE.includes(s) && !OWNER_MOVES[s] && <p className="t-body-s text-text-secondary">No further action.</p>}
          </Card>
          <TrustNote>Members cannot verify their own outcomes. A BECCI reviewer who is not involved in the transaction checks the evidence.</TrustNote>
        </aside>
      </div>
    </main>
  );
}
