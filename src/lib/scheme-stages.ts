// Scheme application stages (pure, safe for client components).
export const STAGES = ["interested", "eligibility_checked", "apply_clicked", "redirected", "submitted", "under_review", "approved", "rejected"] as const;
export type Stage = (typeof STAGES)[number];
export const STAGE_LABEL: Record<Stage, string> = {
  interested: "Interested", eligibility_checked: "Eligibility checked", apply_clicked: "Apply clicked", redirected: "Redirected",
  submitted: "Application submitted", under_review: "Under review", approved: "Approved", rejected: "Rejected",
};
export const isStage = (s: unknown): s is Stage => typeof s === "string" && (STAGES as readonly string[]).includes(s);
