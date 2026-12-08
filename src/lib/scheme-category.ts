// Scheme category for analytics, derived from the scheme's own funding type (first match wins). Pure module.
export const SCHEME_CATEGORIES = ["Incubation & equity", "Training & mentoring", "Subsidy", "Grant", "Loan & credit", "Market access", "Tax, approvals & registration", "Other"] as const;
export type SchemeCategory = (typeof SCHEME_CATEGORIES)[number];
const RULES: [RegExp, SchemeCategory][] = [
  [/incubat|equity|accelerat|fab lab|prototyp/i, "Incubation & equity"],
  [/training|skill|mentor|stipend/i, "Training & mentoring"],
  [/subsid/i, "Subsidy"],
  [/grant|revolving fund/i, "Grant"],
  [/loan|credit|invoice|guarantee/i, "Loan & credit"],
  [/procurement|market|trade fair/i, "Market access"],
  [/tax|duty|approval|registration|recognition|certification/i, "Tax, approvals & registration"],
];
export const schemeCategory = (fundingType: string): SchemeCategory => RULES.find(([r]) => r.test(fundingType))?.[1] ?? "Other";
export const isSchemeCategory = (c: unknown): c is SchemeCategory => typeof c === "string" && (SCHEME_CATEGORIES as readonly string[]).includes(c);
