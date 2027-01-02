// BECCI Opportunity Engine — Detail page (/opportunities/[id]).
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { loadMemberOpportunities } from "@/lib/opportunities-server";
import { Alert, Card, MemberPage, StatusPill } from "@/design/ui";
import { OPP_CATEGORIES } from "@/lib/opportunities";
import { OpportunityDetailActions } from "./OpportunityDetailActions";
import { db } from "@/lib/db";
import { schemeIdOf } from "@/lib/scheme-tracking";

export const metadata: Metadata = { title: "Opportunity details" };

export default async function OpportunityDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ src?: string }> }) {
  const me = await requireMember();
  const rawId = decodeURIComponent((await params).id);
  const { items, saved } = await loadMemberOpportunities(me, rawId);
  const item = items.find((i) => i.id === rawId);
  if (!item) notFound();

  const sid = schemeIdOf(item.id);
  const app = sid ? await db.schemeApplication.findUnique({ where: { memberId_schemeId: { memberId: me.id, schemeId: sid } }, select: { stage: true, reference: true, submittedAt: true, submittedSource: true, outcomeSource: true } }) : null;
  const src = (await searchParams).src;
  const catLabel = OPP_CATEGORIES.find((c) => c.value === item.category)?.label ?? item.category;

  const actions = (
    <OpportunityDetailActions stacked id={item.id} title={item.title} link={item.link} initialSaved={saved.includes(item.id)}
      source={src === "saved" || src === "list" || src === "share" || src === "activity" || src === "dashboard" ? src : "direct"}
      match={item.matchLabel ?? null} reasons={item.eligibility} missing={item.missing}
      app={app ? { stage: app.stage, reference: app.reference, submittedSource: app.submittedSource, outcomeSource: app.outcomeSource } : null} />
  );

  return (
    <MemberPage wide crumb="Opportunity Engine" back="/opportunities" title={item.title} lead={`${item.provider} · ${item.level}${item.state ? ` (${item.state})` : ""}`}>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start xl:grid-cols-[minmax(0,1fr)_380px]" data-opportunity-detail>
        {/* 1. What it is: category, benefit */}
        <div className="flex min-w-0 flex-col gap-5 lg:col-start-1 lg:row-start-1">
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill tone="info">{catLabel}</StatusPill>
            {item.isSample && <StatusPill tone="warning">Sample data</StatusPill>}
            {item.deadline && <StatusPill tone="neutral">Deadline: {item.deadline}</StatusPill>}
          </div>
          <Card as="section" aria-labelledby="benefit" className="flex flex-col gap-3 p-6 lg:p-7">
            <h2 id="benefit" className="t-overline text-text-accent">Benefit &amp; overview</h2>
            <p className="text-[20px] font-medium leading-[30px] tracking-[-0.01em] text-text-primary">{item.summary}</p>
            {item.description && item.description !== item.summary && (
              <p className="t-body-m whitespace-pre-line text-text-secondary">{item.description}</p>
            )}
          </Card>
        </div>

        {/* 2. The main action, kept in view on desktop */}
        <aside aria-label="Apply" className="flex flex-col gap-4 lg:sticky lg:top-20 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <Card className="flex flex-col gap-4 p-5 lg:p-6">
            <div className="flex flex-col gap-1">
              <h2 className="sec-title">Apply for this {item.category === "scheme" ? "scheme" : "opportunity"}</h2>
              <p className="t-body-s text-text-secondary">You apply on the official portal. BECCI does not submit on your behalf.</p>
            </div>
            {actions}
          </Card>
        </aside>

        {/* 3. Supporting information */}
        <div className="flex min-w-0 flex-col gap-5 lg:col-start-1 lg:row-start-2">
          {item.eligibility.length > 0 && (
            <Card as="section" aria-labelledby="elig" className="p-6 lg:p-7">
              <h2 id="elig" className="t-overline text-text-accent">Eligibility information</h2>
              <ul className="mt-3 flex flex-col divide-y divide-border-subtle" role="list">
                {item.eligibility.map((e) => (
                  <li key={e} className="t-body-m flex items-start gap-3 py-2.5 text-text-primary first:pt-0 last:pb-0">
                    <span className="mt-[9px] size-1.5 shrink-0 rounded-full bg-signature-gold" aria-hidden />{e}
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {item.missing.length > 0 && (
            <Alert tone="warning" title="Needed to confirm eligibility">
              {item.missing.join(", ")}
            </Alert>
          )}
          <Alert tone="info" title="Disclaimer">
            BECCI provides guidance and discovery only. Final eligibility, funding and approval rest with the issuing department or institution.
          </Alert>
        </div>
      </div>
    </MemberPage>
  );
}
