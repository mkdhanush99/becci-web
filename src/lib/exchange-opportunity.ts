// Opportunity Exchange rules. Pure module (no server imports), unit-tested in scripts/test-growth.ts.
// BECCI does not endorse, guarantee or verify member opportunities; "officially verified" is set only by a moderator.
import { istDate } from "./growth-policy";

export const OPP_CATEGORIES = {
  dealership: "Dealership",
  distributorship: "Distributorship",
  supplier: "Supplier requirement",
  buyer: "Buyer requirement",
  bulk: "Bulk purchase",
  partnership: "Business partnership",
  jv: "Joint venture",
  manufacturing: "Manufacturing",
  franchise: "Franchise",
  tender: "Tender or contract",
  investment: "Investment partnership",
} as const;
export type OppCategory = keyof typeof OPP_CATEGORIES;

export const OPP_STATUS = {
  draft: "Draft", submitted: "Submitted", under_review: "Under review", info_required: "Clarification requested",
  published: "Published", responses: "Responses received", closed: "Closed", expired: "Expired", withdrawn: "Withdrawn",
  rejected: "Not published", suspended: "Suspended",
} as const;
export type OppStatus = keyof typeof OPP_STATUS;
export const OPP_TONE: Record<OppStatus, "neutral" | "info" | "success" | "warning" | "error"> = {
  draft: "neutral", submitted: "info", under_review: "info", info_required: "warning", published: "success", responses: "success",
  closed: "neutral", expired: "neutral", withdrawn: "neutral", rejected: "error", suspended: "error",
};

export const LIVE: OppStatus[] = ["published", "responses"];
export const PUBLIC_AFTER: OppStatus[] = ["published", "responses", "closed", "expired"];
export const EDITABLE: OppStatus[] = ["draft", "info_required"];

/** Owner moves. */
export const OWNER_MOVES: Partial<Record<OppStatus, OppStatus[]>> = {
  draft: ["submitted", "withdrawn"],
  info_required: ["submitted", "withdrawn"],
  submitted: ["withdrawn"],
  under_review: ["withdrawn"],
  published: ["closed", "withdrawn"],
  responses: ["closed", "withdrawn"],
};
/** Moderator moves. */
export const MOD_MOVES: Partial<Record<OppStatus, OppStatus[]>> = {
  submitted: ["under_review", "published", "info_required", "rejected"],
  under_review: ["published", "info_required", "rejected"],
  published: ["suspended"],
  responses: ["suspended"],
  suspended: ["published"],
};
/** A note to the owner is required for these (and for reinstating a suspended opportunity). */
export const MOD_NOTE_REQUIRED: OppStatus[] = ["info_required", "rejected", "suspended"];
export const MOD_LABEL: Partial<Record<OppStatus, string>> = {
  under_review: "Start review", published: "Approve and publish", info_required: "Request clarification", rejected: "Reject publication", suspended: "Suspend",
};

/** Status as members see it: a live opportunity past its closing date is expired even before the daily job runs. */
export function effectiveStatus(o: { status: string; closesOn: string }, today = istDate()): OppStatus {
  const s = (o.status in OPP_STATUS ? o.status : "draft") as OppStatus;
  return LIVE.includes(s) && o.closesOn < today ? "expired" : s;
}

export type OppInput = {
  title: string; category: string; description: string; organisation: string; state: string; district: string; location: string;
  industry: string; capability: string; estimate: string; eligibility: string; closesOn: string; contactPref: string; visibility: string;
  source: string; sourceUrl: string;
};

/** Field errors for submission. Drafts only need a title. */
export function checkOpportunity(i: OppInput, forSubmit: boolean, today = istDate()): Record<string, string> {
  const e: Record<string, string> = {};
  if (i.title.length < 8) e.title = "Give a clear title of at least 8 characters.";
  if (!forSubmit) return e;
  if (!(i.category in OPP_CATEGORIES)) e.category = "Choose a category.";
  if (i.description.length < 40) e.description = "Describe the opportunity in at least 40 characters.";
  if (i.organisation.length < 2) e.organisation = "Name the business or organisation.";
  if (!i.state) e.state = "Choose the state.";
  if (!i.industry) e.industry = "Choose the industry.";
  if (i.capability.length < 3) e.capability = "Say what capability is needed.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(i.closesOn)) e.closesOn = "Choose the closing date.";
  else if (i.closesOn <= today) e.closesOn = "The closing date must be after today.";
  else if (i.closesOn > istDate(new Date(Date.parse(`${today}T12:00:00+05:30`) + 366 * 864e5))) e.closesOn = "The closing date can be at most one year away.";
  if (!["platform", "message"].includes(i.contactPref)) e.contactPref = "Choose how members may contact you.";
  if (!["members", "active"].includes(i.visibility)) e.visibility = "Choose who can see it.";
  if (i.source === "external") {
    if (!/^https:\/\/[^\s]{4,}$/.test(i.sourceUrl)) e.sourceUrl = "Give the https link of the original source.";
  } else if (i.source !== "member") e.source = "Choose where this opportunity comes from.";
  if (/\b[6-9]\d{9}\b/.test(`${i.description} ${i.eligibility}`) || /[\w.+-]+@[\w-]+\.[\w.]+/.test(`${i.description} ${i.eligibility}`))
    e.description = "Remove phone numbers and email addresses. Members contact you through BECCI.";
  return e;
}

/** Can this viewer see the opportunity at all? */
export function canView(o: { ownerId: string; status: string; visibility: string; closesOn: string }, v: { id: string; active: boolean; responded: boolean }): boolean {
  if (o.ownerId === v.id || v.responded) return true;
  if (!PUBLIC_AFTER.includes(effectiveStatus(o))) return false;
  return o.visibility !== "active" || v.active;
}

export const SOURCE_LABEL = (o: { source: string; officialVerified: boolean }) =>
  o.officialVerified ? "Officially verified" : o.source === "external" ? "Externally sourced" : "Member-submitted";
