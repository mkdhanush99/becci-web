import "server-only";
import { db } from "./db";
import type { Profile } from "./match";
import { primaryBusiness } from "./business-server";
import {
  SAMPLE_OPPORTUNITIES, parseOppPost, schemeToOpportunity,
  type OppActivity, type OpportunityItem,
} from "./opportunities";

export async function loadMemberOpportunities(me: { id: string; type: string; data: string; communityId: number | null }, openId = "") {
  // Government schemes live in Opportunities & Schemes (/discover?tab=schemes) only, so they are not repeated here
  // (BECCI review 2026-12-12). This feed holds BECCI-posted tenders, funding and training;
  // a scheme is added only when it is the one being opened (`openId`) or one the member saved.
  const posts = await db.post.findMany({ where: { kind: "OPPORTUNITY" }, orderBy: { createdAt: "desc" } });
  let parsed: { reg?: Record<string, unknown>; bdp?: Record<string, unknown> } = {};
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

  const schemeIds = [...new Set([openId, ...saved])].map((x) => Number(/^scheme:(\d{1,9})$/.exec(x)?.[1])).filter(Boolean);
  const schemes = schemeIds.length ? await schemeItems(me, parsed, schemeIds) : [];

  return {
    items: [...customItems, ...schemes, ...samples],
    saved,
    activity,
  };
}

async function schemeItems(me: { id: string; type: string; communityId: number | null }, parsed: { reg?: Record<string, unknown>; bdp?: Record<string, unknown> }, ids: number[]) {
  const [community, biz, schemes] = await Promise.all([
    me.communityId ? db.community.findUnique({ where: { id: me.communityId } }) : null,
    primaryBusiness(me.id),
    db.scheme.findMany({ where: { id: { in: ids }, status: "published" }, orderBy: { name: "asc" } }),
  ]);
  const reg = parsed.reg ?? {}, roles = parsed.bdp?.roles;
  const hasBiz = !!biz || (Array.isArray(roles) && roles.includes("business"));
  const yearEst = biz?.d.established ? Number(biz.d.established) : null;
  const profile: Profile = {
    state: community?.state ?? (reg.state === "Telangana" ? "TS" : reg.state === "Andhra Pradesh" ? "AP" : String(reg.state ?? "")),
    centralObc: !!community?.centralObc,
    stateBc: !!community?.stateBc,
    type: me.type === "BUSINESS" || hasBiz ? "BUSINESS" : "INDIVIDUAL",
    inBusiness: hasBiz,
    udyam: biz?.d.regs?.udyam?.masked || String(reg.udyam ?? ""),
    yearEst: yearEst && !Number.isNaN(yearEst) ? yearEst : null,
    employees: null,
  };
  return schemes.map((s) => schemeToOpportunity(s, profile));
}
