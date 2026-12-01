import "server-only";
import { db } from "./db";
import type { Profile } from "./match";
import {
  SAMPLE_OPPORTUNITIES, parseOppPost, schemeToOpportunity,
  type OppActivity, type OpportunityItem,
} from "./opportunities";
import { primaryBusiness } from "./business-server";

export async function loadMemberOpportunities(me: { id: string; type: string; data: string; communityId: number | null }) {
  const [community, biz, schemes, posts] = await Promise.all([
    me.communityId ? db.community.findUnique({ where: { id: me.communityId } }) : null,
    primaryBusiness(me.id),
    db.scheme.findMany({ where: { status: "published" }, orderBy: { name: "asc" } }),
    db.post.findMany({ where: { kind: "OPPORTUNITY" }, orderBy: { createdAt: "desc" } }),
  ]);

  let parsed: { reg?: Record<string, unknown>; bdp?: Record<string, unknown> } = {};
  try { parsed = JSON.parse(me.data || "{}"); } catch { parsed = {}; }
  const reg = parsed.reg ?? {};
  const bdp = parsed.bdp ?? {};

  const stateCode = community?.state ?? (reg.state === "Telangana" ? "TS" : reg.state === "Andhra Pradesh" ? "AP" : String(reg.state ?? ""));
  const hasBiz = !!biz || (Array.isArray(bdp.roles) && bdp.roles.includes("business"));
  const udyam = biz?.d.regs?.udyam?.masked || String(reg.udyam ?? "");
  const yearEst = biz?.d.established ? Number(biz.d.established) : null;

  const profile: Profile = {
    state: stateCode,
    centralObc: !!community?.centralObc,
    stateBc: !!community?.stateBc,
    type: me.type === "BUSINESS" || hasBiz ? "BUSINESS" : "INDIVIDUAL",
    inBusiness: hasBiz,
    udyam,
    yearEst: yearEst && !Number.isNaN(yearEst) ? yearEst : null,
    employees: null,
  };

  const schemeItems = schemes.map((s) => schemeToOpportunity(s, profile));
  const customItems = posts.map(parseOppPost).filter((x): x is OpportunityItem => !!x && x.status === "published");
  const samples = customItems.length === 0 ? SAMPLE_OPPORTUNITIES : [];

  const saved: string[] = Array.isArray(bdp.savedOpportunities)
    ? bdp.savedOpportunities.filter((x): x is string => typeof x === "string")
    : [];
  const activity: OppActivity[] = Array.isArray(bdp.opportunityActivity)
    ? (bdp.opportunityActivity as OppActivity[]).slice(0, 30)
    : [];

  return {
    items: [...customItems, ...schemeItems, ...samples],
    saved,
    activity,
  };
}
