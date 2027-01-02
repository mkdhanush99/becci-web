// Startup, Innovation & Manufacturing Hub — Phase 3 (/innovation-hub).
import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  SAMPLE_INVESTORS, SAMPLE_MENTORS, SAMPLE_PROGRAMMES, SAMPLE_STARTUPS, businessToHubStartup, HUB_OWNER_STATUSES,
} from "@/lib/innovation-hub";
import { InnovationHubClient } from "./InnovationHubClient";

export const metadata: Metadata = { title: "Startup, Innovation & Manufacturing Hub" };

export default async function InnovationHubPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const me = await requireMember();
  const sp = await searchParams;

  const listed = await db.member.findMany({ where: { role: "member", status: { in: HUB_OWNER_STATUSES } }, select: { id: true } });
  const businesses = await db.business.findMany({
    where: { archivedAt: null, memberId: { in: listed.map((x) => x.id) } },
    select: { id: true, memberId: true, name: true, data: true },
    orderBy: { updatedAt: "desc" },
    take: 40,
  });

  const memberIds = [...new Set(businesses.map((b) => b.memberId))];
  const members = memberIds.length
    ? await db.member.findMany({ where: { id: { in: memberIds } }, select: { id: true, data: true } })
    : [];
  const placeByMember = new Map(members.map((m) => {
    try {
      const reg = JSON.parse(m.data || "{}").reg ?? {};
      return [m.id, [reg.district, reg.state].filter(Boolean).join(", ")] as const;
    } catch {
      return [m.id, ""] as const;
    }
  }));

  const realStartups = businesses.map((b) => businessToHubStartup(b, placeByMember.get(b.memberId) ?? ""));
  const startups = [...realStartups, ...SAMPLE_STARTUPS];

  let appliedIds: string[] = [];
  let mentorReqIds: string[] = [];
  try {
    const bdp = JSON.parse(me.data || "{}").bdp ?? {};
    if (Array.isArray(bdp.programmeApplications)) appliedIds = bdp.programmeApplications.map((a: { id: string }) => a.id);
    if (Array.isArray(bdp.mentorshipRequests)) mentorReqIds = bdp.mentorshipRequests.map((r: { id: string }) => r.id);
  } catch {}

  const initialTab = sp.tab === "programmes" || sp.tab === "mentors" || sp.tab === "investors" ? sp.tab : "directory";

  return (
    <InnovationHubClient
      initialTab={initialTab}
      startups={startups}
      programmes={SAMPLE_PROGRAMMES}
      mentors={SAMPLE_MENTORS}
      investors={SAMPLE_INVESTORS}
      appliedIds={appliedIds}
      mentorReqIds={mentorReqIds}
    />
  );
}
