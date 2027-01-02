// Startup & Manufacturing Showcase detail page (/innovation-hub/startups/[id]).
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { HUB_OWNER_STATUSES, SAMPLE_STARTUPS, businessToHubStartup } from "@/lib/innovation-hub";
import { Card, MemberPage, StatusPill } from "@/design/ui";

export const metadata: Metadata = { title: "Startup & Enterprise Showcase" };

export default async function StartupShowcasePage({ params }: { params: Promise<{ id: string }> }) {
  await requireMember();
  const rawId = decodeURIComponent((await params).id);
  const sample = SAMPLE_STARTUPS.find((s) => s.id === rawId);

  let startup = sample ?? null;
  if (!startup) {
    const b = await db.business.findFirst({ where: { id: rawId, archivedAt: null }, select: { id: true, memberId: true, name: true, data: true } });
    if (!b) notFound();
    const owner = await db.member.findUnique({ where: { id: b.memberId }, select: { data: true, role: true, status: true } });
    // Only businesses of listed members (same rule as the Hub list); anything else reads as not found.
    if (!owner || owner.role !== "member" || !HUB_OWNER_STATUSES.includes(owner.status)) notFound();
    let place = "";
    try {
      const reg = JSON.parse(owner?.data || "{}").reg ?? {};
      place = [reg.district, reg.state].filter(Boolean).join(", ");
    } catch {}
    startup = businessToHubStartup(b, place);
  }

  return (
    <MemberPage crumb="Innovation Hub" back="/innovation-hub" title={startup.name} lead={`${startup.sector} · ${startup.place}`}>
      <Card className="flex flex-col gap-4 p-6">
        <div className="flex flex-wrap gap-2">
          <StatusPill tone="info">{startup.stage}</StatusPill>
          {startup.isSample && <StatusPill tone="warning">Sample showcase</StatusPill>}
        </div>
        <p className="t-body-m text-text-primary">{startup.summary}</p>
        <p className="t-body-s whitespace-pre-line text-text-secondary">{startup.fullDesc}</p>
      </Card>
    </MemberPage>
  );
}
