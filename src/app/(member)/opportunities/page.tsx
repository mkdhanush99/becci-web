// BECCI Opportunity Engine — Phase 2 (/opportunities)
import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { loadMemberOpportunities } from "@/lib/opportunities-server";
import { OpportunitiesClient } from "./OpportunitiesClient";

export const metadata: Metadata = { title: "Opportunity Engine" };

export default async function OpportunitiesPage({ searchParams }: { searchParams: Promise<{ cat?: string; tab?: string }> }) {
  const me = await requireMember();
  const sp = await searchParams;
  const { items, saved, activity } = await loadMemberOpportunities(me);

  return (
    <OpportunitiesClient
      items={items}
      initialSaved={saved}
      activity={activity}
      initialCategory={sp.cat ?? ""}
      initialTab={sp.tab === "saved" ? "saved" : sp.tab === "activity" ? "activity" : "discover"}
    />
  );
}
