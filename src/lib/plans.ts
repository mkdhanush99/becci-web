// Membership plan display helpers (pure; safe in client and server code). The plans themselves are the paid
// categories in the Category table: the fee and term come from there, never from this file.
export type Plan = { id: number; name: string; fee: number; term: string };

export const isLifetime = (p: { term?: string } | null | undefined) => p?.term === "lifetime";
export const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
export const planShort = (name: string) => name.replace(/\s+membership$/i, "");
/** "₹999 a year" / "₹9,999 once" */
export const priceLine = (p: Plan) => (isLifetime(p) ? `${inr(p.fee)} once` : `${inr(p.fee)} a year`);
/** Monthly equivalent of an annual fee, rounded up to the rupee: ₹999 a year → ₹84 a month. */
export const perMonth = (p: Plan) => Math.ceil(p.fee / 12);
/** Years of the annual plan the lifetime fee roughly equals (₹9,999 ÷ ₹999 ≈ 10). Null when either plan is missing. */
export function breakEvenYears(plans: Plan[]) {
  const a = plans.find((p) => !isLifetime(p)), l = plans.find(isLifetime);
  return a && l && a.fee > 0 ? Math.round(l.fee / a.fee) : null;
}
export const annualPlan = (plans: Plan[]) => plans.find((p) => !isLifetime(p)) ?? null;
export const lifetimePlan = (plans: Plan[]) => plans.find(isLifetime) ?? null;
