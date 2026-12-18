// Initial membership fee waiver rules. Pure module (no server imports), unit-tested in scripts/test-fee-waiver.ts.
// Nothing here sets an amount or a policy: every number comes from the settings an authorised admin saved.
export type Policy = { version: number; enabled: boolean; title: string; mode: string; value: number; categories: string; windowFrom: string; windowTo: string; cap: number | null; approvalRef: string; approvedOn: string };
export type Quote = { originalFee: number; waived: number; payable: number; eligible: boolean; why: string };
export const MODES = { full: "Full joining fee", percent: "Percentage of the joining fee", amount: "Fixed amount (₹)" } as const;

export const policyCategories = (p: Pick<Policy, "categories">): number[] => {
  try { const v = JSON.parse(p.categories || "[]"); return Array.isArray(v) ? v.filter((x) => Number.isInteger(x)) : []; } catch { return []; }
};

/** What an enabled policy needs before it may be switched on. Returns an error or null. */
export function checkPolicy(p: Omit<Policy, "version">): string | null {
  if (!p.title.trim()) return "Give the policy a title.";
  if (!(p.mode in MODES)) return "Choose how much is waived.";
  if (p.mode === "percent" && !(p.value >= 1 && p.value <= 100)) return "Enter a percentage between 1 and 100.";
  if (p.mode === "amount" && !(p.value >= 1 && p.value <= 1_000_000)) return "Enter the amount in whole rupees.";
  if (p.windowFrom && !/^\d{4}-\d{2}-\d{2}$/.test(p.windowFrom)) return "Enter a valid start date.";
  if (p.windowTo && !/^\d{4}-\d{2}-\d{2}$/.test(p.windowTo)) return "Enter a valid end date.";
  if (p.windowFrom && p.windowTo && p.windowFrom > p.windowTo) return "The start date is after the end date.";
  if (p.cap !== null && !(Number.isInteger(p.cap) && p.cap >= 1)) return "The limit must be a whole number of 1 or more, or left empty.";
  if (p.enabled) {
    if (!policyCategories(p).length) return "Choose at least one category the waiver covers.";
    if (p.approvalRef.trim().length < 3) return "Enter BECCI's approval reference (for example the committee resolution number) before switching the waiver on.";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.approvedOn)) return "Enter the date BECCI approved the waiver.";
  }
  return null;
}

/** Quote for one member's joining fee in one category. `submittedDay` is the application day (YYYY-MM-DD, India). */
export function quote(p: Policy | null, c: { categoryId: number; fee: number; submittedDay: string; alreadyWaived: boolean; usedUnderVersion: number }): Quote {
  const none = (why: string): Quote => ({ originalFee: c.fee, waived: 0, payable: c.fee, eligible: false, why });
  if (c.fee <= 0) return none("This category has no joining fee.");
  if (c.alreadyWaived) return none("A joining fee waiver has already been applied for this member.");
  if (!p || !p.enabled) return none("No fee waiver policy is switched on.");
  if (!policyCategories(p).includes(c.categoryId)) return none("The waiver does not cover this category.");
  if (p.windowFrom && c.submittedDay < p.windowFrom) return none(`The waiver covers applications from ${p.windowFrom}.`);
  if (p.windowTo && c.submittedDay > p.windowTo) return none(`The waiver covered applications until ${p.windowTo}.`);
  if (p.cap !== null && c.usedUnderVersion >= p.cap) return none("The number of waivers allowed under this policy has been reached.");
  const waived = p.mode === "full" ? c.fee : p.mode === "percent" ? Math.floor((c.fee * Math.min(100, Math.max(0, p.value))) / 100) : Math.min(Math.max(0, p.value), c.fee);
  return { originalFee: c.fee, waived, payable: c.fee - waived, eligible: waived > 0, why: waived > 0 ? `${p.title} (policy version ${p.version})` : "The waiver amount is zero." };
}
