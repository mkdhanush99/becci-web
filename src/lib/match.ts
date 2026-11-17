// Rule-based scheme matching. Pure function — no DB, so it's testable and reusable by the mobile API.
// ponytail: rules only; add a Claude pass for plain-language explanations once ANTHROPIC_API_KEY is approved.

export type Label = "strong" | "possible" | "not_eligible";
export type Profile = {
  state: string; // TG | AP
  centralObc: boolean; stateBc: boolean; // member's community on each list (separate classifications)
  type: "INDIVIDUAL" | "BUSINESS";
  inBusiness: boolean;
  udyam: string; yearEst: number | null; employees: number | null;
};
export type SchemeRule = { level: string; state: string; stages: string; socialBasis: string; applicant: string; requiresUdyam: boolean; newUnitOnly: boolean };
export type Match = { label: Label; reasons: string[]; missing: string[] };

// ponytail: stage from year/employee heuristics; replace with turnover/investment fields when the profile collects them.
export function stageOf(p: Profile): string {
  if (!p.inBusiness) return "Aspiring";
  const age = p.yearEst ? new Date().getFullYear() - p.yearEst : null;
  if (age !== null && age <= 2) return "New";
  if (p.employees === null) return age === null ? "" : "Micro";
  return p.employees < 10 ? "Micro" : p.employees < 50 ? "Growing" : "Established";
}

export function match(p: Profile, s: SchemeRule): Match {
  const no: string[] = [], yes: string[] = [], missing: string[] = [];
  const stage = stageOf(p);
  const stages = s.stages.split(",").filter(Boolean);

  if (s.level === "State" && s.state && s.state !== p.state) no.push(`Only for ${s.state}`);
  // Central and State lists are separate: being on one never counts as the other.
  if (s.socialBasis === "central") (p.centralObc ? yes : no).push(p.centralObc ? "Your community is on the Central OBC list" : "Needs Central OBC recognition; your community is on the State list only");
  if (s.socialBasis === "state") (p.stateBc ? yes : no).push(p.stateBc ? "Your community is on the State BC/OBC list" : "Needs State BC/OBC recognition; your community is on the Central list only");
  if (s.applicant === "business" && !p.inBusiness) no.push("For existing businesses");
  if (s.applicant === "individual" && p.type === "BUSINESS") no.push("For individuals");
  if (s.newUnitOnly && p.inBusiness && stage && stage !== "New") no.push("For new units only");

  if (stages.length) {
    if (!stage) missing.push("Year established / employees (to work out your enterprise stage)");
    else if (stages.includes(stage)) yes.push(`Fits your stage: ${stage}`);
    else no.push(`For ${stages.join(" / ")} stage; you look like ${stage}`);
  }
  if (s.requiresUdyam && p.inBusiness) {
    if (p.udyam) yes.push("You have Udyam registration");
    else missing.push("Udyam registration");
  }

  if (no.length) return { label: "not_eligible", reasons: no, missing: [] };
  return { label: missing.length ? "possible" : "strong", reasons: yes.length ? yes : ["No conflicting conditions found in your profile"], missing };
}

// Self-check: node src/lib/match.ts
if (import.meta.url === `file://${process.argv[1]}`) {
  let n = 0;
  const eq = (a: string, b: string) => { n++; if (a !== b) throw new Error(`check ${n}: got ${a}, want ${b}`); };
  const base: Profile = { state: "TG", centralObc: true, stateBc: false, type: "INDIVIDUAL", inBusiness: false, udyam: "", yearEst: null, employees: null };
  const rule: SchemeRule = { level: "Central", state: "", stages: "", socialBasis: "any", applicant: "any", requiresUdyam: false, newUnitOnly: false };
  eq(match(base, { ...rule, socialBasis: "state" }).label, "not_eligible"); // central-only ≠ state
  eq(match(base, { ...rule, socialBasis: "central" }).label, "strong");
  eq(match(base, { ...rule, applicant: "business" }).label, "not_eligible"); // aspiring
  eq(match(base, { ...rule, stages: "Aspiring,New" }).label, "strong");
  eq(match(base, { ...rule, requiresUdyam: true }).label, "strong"); // aspiring never asked for Udyam
  const biz = { ...base, inBusiness: true, yearEst: 2015, employees: 5 };
  eq(match(biz, { ...rule, requiresUdyam: true }).label, "possible");
  eq(match(biz, { ...rule, newUnitOnly: true }).label, "not_eligible");
  eq(match({ ...biz, yearEst: null, employees: null }, { ...rule, stages: "Micro" }).label, "possible");
  eq(match(base, { ...rule, level: "State", state: "AP" }).label, "not_eligible");
  console.log("match.ts: all checks passed");
}
