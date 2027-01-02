// Transparent curation of Engine records for one member (pure; no database). Every point of score comes with the reason
// shown to the member. Community is never a hidden ranking factor: community-specific schemes are only marked when the
// member consented to scheme matching, and the reason says so. Nothing here claims eligibility or a chance of winning.

export type Weights = { business: number; procurement: number; capability: number; geography: number; enterprise: number; interests: number };
export const DEFAULT_WEIGHTS: Weights = { business: 25, procurement: 20, capability: 20, geography: 15, enterprise: 10, interests: 10 };
export const WEIGHT_LABELS: Record<keyof Weights, string> = {
  business: "Business category match", procurement: "Tender / procurement category match", capability: "Product or service capability match",
  geography: "State and geographic match", enterprise: "Enterprise type match", interests: "Member-selected interests",
};

export type CurationProfile = {
  state: string; district: string;
  sectors: string[]; // industry, nature, business categories
  keywords: string[]; // products, services, descriptions (normalised words)
  supplies: "goods" | "services" | "both" | ""; // from nature of business / business kind
  msme: boolean; // Udyam registered
  hasBusiness: boolean;
  interests: string[]; // aspirations, needs, saved/interested categories
  schemeConsent: boolean; // consented to scheme and opportunity communications
  community: string; // e.g. "OBC" when the member's community is on the OBC/BC lists (used only with consent)
  empty: boolean;
};

export type CurationRecord = {
  id: string; kind: string; title: string; category: string; procurement: string; state: string; scope: string; industry: string;
  categories: string; communities: string; search: string; deadline: string; status: string; publishedOn: string; firstSeenAt: Date;
  hasEligibilityCriteria: boolean;
};

export type Classification = "strong" | "potential" | "review" | "unknown";
export const CLASS_LABEL: Record<Classification, string> = { strong: "Strong relevance", potential: "Potential relevance", review: "Needs eligibility review", unknown: "Not enough information" };
export type Curated = { id: string; score: number; cls: Classification; reasons: string[]; tags: string[] };

const STOP = new Set("and or the of for to in on with a an by at from as is are be this that other others all any not our your products product services service business enterprise company india indian government state national supply supplies work works".split(" "));
export const words = (s: string) => [...new Set(s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w)))];

// Portal sectors (org.ts SECTORS) ↔ Engine sectors, by shared stem.
const SECTOR_STEMS: [RegExp, string][] = [
  [/manufactur/i, "manufactur"], [/trad|distribut/i, "trad"], [/health|medic|pharma/i, "health"], [/educat|training|skill/i, "educat"],
  [/agri|farm|dairy|fisher/i, "agri"], [/\bit\b|tech|software|digital|computer/i, "tech"], [/construct|infra|civil|building/i, "construct"],
  [/financ|professional|consult|account/i, "financ"], [/hospital|tourism|hotel|travel/i, "hospital"], [/food|bakery|spice|pickle|snack/i, "food"],
  [/textile|garment|handloom|apparel/i, "textile"], [/transport|logistic|vehicle/i, "transport"], [/service/i, "service"],
];
const stems = (s: string) => SECTOR_STEMS.filter(([re]) => re.test(s)).map(([, k]) => k);

export function daysUntil(deadline: string, today: string) {
  if (!deadline) return null;
  return Math.round((Date.parse(`${deadline}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}
export const isClosed = (r: { deadline: string; status: string }, today: string) =>
  ["closed", "expired", "cancelled"].includes(r.status) || (!!r.deadline && r.deadline < today);

export function curate(p: CurationProfile, r: CurationRecord, w: Weights, today: string): Curated {
  const reasons: string[] = [], tags: string[] = [];
  let score = 0;
  const hay = `${r.title} ${r.industry} ${r.categories} ${r.search}`.toLowerCase();
  const total = Object.values(w).reduce((a, b) => a + b, 0) || 1;
  const add = (pts: number, reason: string) => { score += pts; reasons.push(reason); };

  // 1. Business category
  const rs = new Set(stems(`${r.industry} ${r.categories}`));
  const hit = p.sectors.find((s) => stems(s).some((k) => rs.has(k)));
  if (hit) { add(w.business, `Matches your business category (${hit}).`); tags.push("business"); }
  else if (r.kind === "scheme" && p.hasBusiness && /msme|business|entrepreneur/i.test(r.categories)) add(w.business * 0.6, "A scheme for MSMEs and businesses like yours.");

  // 2. Tender / procurement category
  if (r.kind === "tender" && p.supplies && r.procurement) {
    const g = /good|supply|product/i.test(r.procurement), sv = /service|consult/i.test(r.procurement), wk = /work|construct/i.test(r.procurement);
    if ((g && (p.supplies === "goods" || p.supplies === "both")) || (sv && (p.supplies === "services" || p.supplies === "both")) || (wk && p.sectors.some((s) => /construct|infra/i.test(s))))
    { tags.push("procurement"); add(w.procurement, `A ${r.procurement.toLowerCase()} tender, and your business ${p.supplies === "services" ? "provides services" : p.supplies === "goods" ? "supplies products" : "supplies products and services"}.`); }
  } else if (r.kind !== "tender" && p.interests.some((i) => /fund|loan|credit|finance|subsid|grant/i.test(i)) && /loan|subsid|grant|credit|fund/i.test(`${r.category} ${r.categories}`)) {
    add(w.procurement, "Funding support, which you said you are looking for.");
  }

  // 3. Product / service capability
  const kw = p.keywords.filter((k) => hay.includes(k));
  if (kw.length) { tags.push("capability"); add(Math.min(1, kw.length / 2) * w.capability, `Mentions ${kw.slice(0, 3).map((k) => `“${k}”`).join(", ")}, from your products and services.`); }

  // 4. Geography
  const st = r.state.toLowerCase();
  if (p.state && st.split(/,\s*/).includes(p.state.toLowerCase())) add(w.geography, `Relevant to your registered state, ${p.state}.`);
  else if (!r.state) add(w.geography * 0.5, r.kind === "scheme" ? "A central government scheme open across India." : "Open to suppliers across India.");
  else if (r.kind === "scheme") tags.push("other-state");

  // 5. Enterprise type
  if (p.msme && /msme|udyam|micro|small enterprise|mse\b/i.test(hay)) add(w.enterprise, "Mentions MSMEs, and you have an Udyam registration.");
  else if (p.hasBusiness && r.kind === "scheme" && /entrepreneur|msme|business/i.test(`${r.categories} ${r.industry}`)) add(w.enterprise * 0.5, "Appears to fit your enterprise type.");

  // 6. Interests
  const ih = p.interests.find((i) => words(i).some((x) => hay.includes(x)));
  if (ih) { tags.push("interest"); add(w.interests, `Matches your interest: ${ih}.`); }
  if (p.schemeConsent && p.community && r.communities && new RegExp(`\\b${p.community}\\b`, "i").test(r.communities)) {
    reasons.push(`Lists ${r.communities} applicants; shown because you agreed to scheme matching.`);
    score += w.interests * 0.5;
  }

  let pct = Math.round((score / total) * 100);
  // Secondary factors never outweigh a mismatch: they apply only once there is a real match.
  const d = daysUntil(r.deadline, today);
  if (d !== null && d >= 0 && d <= 7) { tags.push("closing-soon"); if (pct >= 30) { pct += 4; reasons.push(d === 0 ? "Deadline is today." : `Deadline approaching: ${d} day${d === 1 ? "" : "s"} left.`); } }
  const fresh = Date.now() - r.firstSeenAt.getTime() < 3 * 86_400_000;
  if (fresh) { tags.push("new"); if (pct >= 30) pct += 2; }
  pct = Math.min(100, pct);
  if (tags.includes("other-state")) pct = Math.min(pct, 25);

  const cls: Classification = p.empty ? "unknown" : pct >= 55 ? (r.hasEligibilityCriteria && r.kind === "scheme" ? "review" : "strong") : pct >= 30 ? (r.hasEligibilityCriteria ? "review" : "potential") : "unknown";
  return { id: r.id, score: pct, cls, reasons, tags };
}
