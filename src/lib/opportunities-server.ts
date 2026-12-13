import "server-only";
import { db } from "./db";
import {
  SAMPLE_OPPORTUNITIES, parseOppPost,
  type OppActivity, type OpportunityItem,
} from "./opportunities";

export async function loadMemberOpportunities(me: { id: string; type: string; data: string; communityId: number | null }) {
  // Government schemes live in Opportunities & Schemes (/discover?tab=schemes) only, so they are not repeated here
  // (BECCI review 2026-12-12). This feed holds BECCI-posted tenders, funding and training.
  const posts = await db.post.findMany({ where: { kind: "OPPORTUNITY" }, orderBy: { createdAt: "desc" } });
  let parsed: { bdp?: Record<string, unknown> } = {};
  try { parsed = JSON.parse(me.data || "{}"); } catch { parsed = {}; }
  const bdp = parsed.bdp ?? {};
  const customItems = posts.map(parseOppPost).filter((x): x is OpportunityItem => !!x && x.status === "published" && x.category !== "scheme");
  const samples = customItems.length === 0 ? SAMPLE_OPPORTUNITIES : [];

  const saved: string[] = Array.isArray(bdp.savedOpportunities)
    ? bdp.savedOpportunities.filter((x): x is string => typeof x === "string")
    : [];
  const activity: OppActivity[] = Array.isArray(bdp.opportunityActivity)
    ? (bdp.opportunityActivity as OppActivity[]).slice(0, 30)
    : [];

  return {
    items: [...customItems, ...samples],
    saved,
    activity,
  };
}
