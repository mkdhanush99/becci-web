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
  const { items, saved } = await loadMemberOpportunities(me);
  const item = items.find((i) => i.id === rawId);
  if (!item) notFound();

  const sid = schemeIdOf(item.id);
  const app = sid ? await db.schemeApplication.findUnique({ where: { memberId_schemeId: { memberId: me.id, schemeId: sid } }, select: { stage: true, reference: true, submittedAt: true, submittedSource: true, outcomeSource: true } }) : null;
  const src = (await searchParams).src;
  const catLabel = OPP_CATEGORIES.find((c) => c.value === item.category)?.label ?? item.category;

  return (
    <MemberPage crumb="Opportunity Engine" back="/opportunities" title={item.title} lead={`${item.provider} · ${item.level}${item.state ? ` (${item.state})` : ""}`}>
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill tone="info">{catLabel}</StatusPill>
          {item.isSample && <StatusPill tone="warning">Sample data</StatusPill>}
          {item.deadline && <StatusPill tone="neutral">Deadline: {item.deadline}</StatusPill>}
        </div>

        <Card className="flex flex-col gap-4 p-6">
          <div>
            <h2 className="t-h3 text-text-primary">Benefit & overview</h2>
            <p className="t-body-m mt-1 text-text-primary">{item.summary}</p>
            {item.description && item.description !== item.summary && (
              <p className="t-body-s mt-2 whitespace-pre-line text-text-secondary">{item.description}</p>
            )}
          </div>

          {item.eligibility.length > 0 && (
            <div className="border-t border-border-subtle pt-4">
              <h3 className="t-h4 text-text-primary">Eligibility information</h3>
              <ul className="t-body-s mt-2 list-disc space-y-1 pl-5 text-text-secondary">
                {item.eligibility.map((e) => <li key={e}>{e}</li>)}
              </ul>
            </div>
          )}

          {item.missing.length > 0 && (
            <Alert tone="warning" title="Needed to confirm eligibility">
              {item.missing.join(", ")}
            </Alert>
          )}

          <div className="border-t border-border-subtle pt-4">
            <OpportunityDetailActions id={item.id} title={item.title} link={item.link} initialSaved={saved.includes(item.id)}
              source={src === "saved" || src === "list" || src === "share" || src === "activity" || src === "dashboard" ? src : "direct"}
              match={item.matchLabel ?? null} reasons={item.eligibility} missing={item.missing}
              app={app ? { stage: app.stage, reference: app.reference, submittedSource: app.submittedSource, outcomeSource: app.outcomeSource } : null} />
          </div>
        </Card>

        <Alert tone="info" title="Disclaimer">
          BECCI provides guidance and discovery only. Final eligibility, funding and approval rest with the issuing department or institution.
        </Alert>
      </div>
    </MemberPage>
  );
}
