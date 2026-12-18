// Business Impact Ledger rules. Pure module (no server imports), unit-tested in scripts/test-growth.ts.
// Self-reported, submitted, verified and rejected outcomes are kept apart. Only "verified" outcomes, and only the
// reviewer's verifiedValue / verifiedJobs, count towards verified totals.

export const OUT_TYPES = {
  order: "Order or sale won", supply: "Supply contract", partnership: "Partnership formed", jv: "Joint venture formed",
  employment: "Jobs created", investment: "Investment received", other: "Other business outcome",
} as const;
export type OutType = keyof typeof OUT_TYPES;

export const OUT_SOURCES = { direct: "My own business (no BECCI link)", referral: "BECCI referral", enquiry: "Passport enquiry", opportunity: "Opportunity Exchange", consortium: "Consortium" } as const;
export type OutSource = keyof typeof OUT_SOURCES;

export const OUT_STATUS = {
  draft: "Draft (self-reported)", submitted: "Submitted for verification", under_review: "Under review", verified: "Verified by BECCI",
  rejected: "Not verified", info_required: "Clarification required", withdrawn: "Withdrawn",
} as const;
export type OutStatus = keyof typeof OUT_STATUS;
export const OUT_TONE: Record<OutStatus, "neutral" | "info" | "success" | "warning" | "error"> = {
  draft: "neutral", submitted: "info", under_review: "info", verified: "success", rejected: "error", info_required: "warning", withdrawn: "neutral",
};

export const PENDING: OutStatus[] = ["submitted", "under_review"];
export const EDITABLE: OutStatus[] = ["draft", "info_required"];
export const OWNER_MOVES: Partial<Record<OutStatus, OutStatus[]>> = { draft: ["submitted", "withdrawn"], info_required: ["submitted", "withdrawn"], submitted: ["withdrawn"] };
export const REVIEW_MOVES: Partial<Record<OutStatus, OutStatus[]>> = {
  submitted: ["under_review", "verified", "rejected", "info_required"], under_review: ["verified", "rejected", "info_required"],
};
export const REVIEW_LABEL: Partial<Record<OutStatus, string>> = { under_review: "Start review", verified: "Verify", rejected: "Do not verify", info_required: "Ask for clarification" };
export const REVIEW_NOTE_REQUIRED: OutStatus[] = ["rejected", "info_required", "verified"];
/** A rejected or withdrawn outcome no longer holds its claim on the linked transaction. */
export const RELEASES_CLAIM: OutStatus[] = ["rejected", "withdrawn"];

export const MAX_VALUE = 1_000_000_000_000; // ₹1 lakh crore: refuse obvious typing errors
export const claimKey = (kind: string, ref: string, type: string) => (kind === "direct" ? null : `${kind}:${ref}:${type}`);

export type OutInput = { type: string; title: string; details: string; outcomeDate: string; value: number; jobs: number; customers: number; counterparty: string; source: string; sourceRef: string; evidenceNote: string };

const num = (s: unknown) => { const t = String(s ?? "").replace(/[,₹\s]/g, ""); return t === "" ? 0 : /^\d+$/.test(t) ? Number(t) : NaN; };
export const parseNum = num;

export function checkOutcome(i: OutInput, forSubmit: boolean, today: string, evidenceDocs = 0): Record<string, string> {
  const e: Record<string, string> = {};
  if (i.title.length < 8) e.title = "Give the outcome a title of at least 8 characters.";
  if (!(i.type in OUT_TYPES)) e.type = "Choose the type of outcome.";
  if (!(i.source in OUT_SOURCES)) e.source = "Choose where the outcome came from.";
  else if (i.source !== "direct" && !i.sourceRef) e.sourceRef = "Choose the referral, enquiry, opportunity or consortium it came from.";
  for (const k of ["value", "jobs", "customers"] as const) if (!Number.isFinite(i[k]) || i[k] < 0) e[k] = "Enter a whole number without decimals.";
  if (i.value > MAX_VALUE) e.value = "Check the value: it is larger than BECCI accepts.";
  if (i.jobs > 100000) e.jobs = "Check the number of jobs.";
  if (/\b[6-9]\d{9}\b/.test(i.details + i.counterparty) || /[\w.+-]+@[\w-]+\.[\w.]+/.test(i.details + i.counterparty)) e.details = "Remove phone numbers and email addresses.";
  if (!forSubmit) return e;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(i.outcomeDate)) e.outcomeDate = "Enter the date of the outcome.";
  else if (i.outcomeDate > today) e.outcomeDate = "The outcome date cannot be in the future.";
  else if (i.outcomeDate < `${Number(today.slice(0, 4)) - 3}${today.slice(4)}`) e.outcomeDate = "Only outcomes from the last three years can be recorded.";
  if (i.details.length < 20) e.details ??= "Describe what happened in at least 20 characters.";
  if (!i.value && !i.jobs && !i.customers && !["partnership", "jv"].includes(i.type)) e.value ??= "Enter the value, jobs or new customers this outcome produced.";
  if (!evidenceDocs && i.evidenceNote.length < 20) e.evidenceNote = "Attach evidence (invoice, purchase order, agreement) or describe the evidence BECCI can check, in at least 20 characters.";
  return e;
}

/** Verification: the reviewer may confirm a lower figure than claimed, never a higher one. */
export function checkVerification(claimed: { value: number; jobs: number }, v: { value: number; jobs: number }): string | null {
  if (!Number.isFinite(v.value) || !Number.isFinite(v.jobs) || v.value < 0 || v.jobs < 0) return "Enter whole numbers for the verified value and jobs.";
  if (v.value > claimed.value || v.jobs > claimed.jobs) return "Verified figures cannot be higher than the member's claim. Ask for a clarification instead.";
  return null;
}

/** A reviewer can never review their own outcome or one where they are a party. */
export const reviewConflict = (reviewerId: string, o: { memberId: string; parties: string }) => {
  let parties: string[] = []; try { parties = JSON.parse(o.parties || "[]"); } catch { /* none */ }
  return reviewerId === o.memberId || parties.includes(reviewerId);
};

type Row = { status: string; type: string; value: number; jobs: number; customers: number; verifiedValue: number; verifiedJobs: number };
/** Separated totals. Verified figures come only from verified outcomes and the reviewer's figures. */
export function summarize(rows: Row[]) {
  const v = rows.filter((r) => r.status === "verified");
  const p = rows.filter((r) => PENDING.includes(r.status as OutStatus));
  return {
    recorded: rows.filter((r) => r.status !== "withdrawn").length,
    verified: v.length, verifiedValue: v.reduce((s, r) => s + r.verifiedValue, 0), verifiedJobs: v.reduce((s, r) => s + r.verifiedJobs, 0),
    partnerships: v.filter((r) => r.type === "partnership" || r.type === "jv").length,
    pending: p.length, pendingClaimed: p.reduce((s, r) => s + r.value, 0),
    drafts: rows.filter((r) => r.status === "draft" || r.status === "info_required").length,
    selfReported: rows.filter((r) => r.status === "draft" || r.status === "info_required").reduce((s, r) => s + r.value, 0),
    rejected: rows.filter((r) => r.status === "rejected").length,
  };
}
