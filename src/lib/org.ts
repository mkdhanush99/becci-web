export const ORG = {
  name: "Bahujan Entrepreneurs Chamber for Commerce & Industry",
  short: "BECCI",
  entity: "A Section 8 (Non-Profit) Company",
  cin: "U94110TS2026NPL222589",
  address: "H No. 1-10-176, AltF Green Tower, Main Road, Begumpet, Hyderabad – 500016, Telangana",
  phone: "9494303234",
  email: "becciglobal@gmail.com",
  tagline: "Building Businesses • Building Bharat",
  // Client to provide official URLs; empty ones are hidden.
  social: { Facebook: "", Instagram: "", YouTube: "", LinkedIn: "", X: "", WhatsApp: "" } as Record<string, string>,
};

export const STATES = { TG: "Telangana", AP: "Andhra Pradesh" } as const;

export const STATUS: Record<string, { label: string; msg: string }> = {
  DRAFT: { label: "Application Draft", msg: "Your application is not submitted yet." },
  OTP_PENDING: { label: "Mobile verification pending", msg: "Verify your mobile number to complete Phase 1." },
  TEMPORARY: { label: "Phase 1 completed · Phase 2 pending", msg: "Your basic registration is complete. Continue to Phase 2 to submit your membership application." },
  SUBMITTED: { label: "Application submitted", msg: "Thank you. Your membership application has been submitted and is awaiting review." },
  UNDER_VERIFICATION: { label: "Under verification", msg: "Our team is reviewing your details and documents." },
  CLARIFICATION: { label: "Clarification required", msg: "We need some clarification. Please read the note, update your application and resubmit." },
  DOCS_REQUIRED: { label: "Documents pending", msg: "Some documents are missing or need re-upload. Please update your application and resubmit." },
  RECOMMENDED: { label: "Recommended for approval", msg: "Your application has been recommended for approval." },
  APPROVED: { label: "Approved", msg: "Your application is approved. Choose your plan and pay online to activate your membership." },
  REJECTED: { label: "Rejected", msg: "We could not approve your application. See the note below." },
  ACTIVE: { label: "Active member", msg: "Welcome to BECCI. Your membership is active." },
  HOLD: { label: "Suspended", msg: "Your membership is suspended pending review. You will be told the concern and given time to respond." },
  CANCELLED: { label: "Cancelled", msg: "This membership has been cancelled." },
  EXPIRED: { label: "Expired", msg: "Your membership has expired. Please renew." },
};
export const EDITABLE_STATUSES = ["TEMPORARY", "CLARIFICATION", "DOCS_REQUIRED"]; // member may edit Phase 2 and (re)submit

export const fmtTemp = (n?: number | null) => (n ? `BECCI-TMP-${String(n).padStart(6, "0")}` : "");

export const FEATURES: Record<string, string> = {
  dashboard: "Member Dashboard",
  directory: "Members Directory",
  networking: "Business Networking",
  marketplace: "B2B Marketplace",
  schemes: "Scheme Recommendations",
  support: "Member Support Centre",
  events: "Member Events",
  invite: "Invite an OBC/BC Member",
};

export const SECTORS = ["Manufacturing", "Trading & Distribution", "Services", "Healthcare", "Education & Training", "Agriculture & Allied", "IT & Technology", "Construction & Infrastructure", "Finance & Professional Services", "Hospitality & Tourism", "Other"];

export const classification = (c: { centralObc: boolean; stateBc: boolean }) =>
  c.centralObc && c.stateBc ? "Central OBC + State BC/OBC" : c.centralObc ? "Central OBC" : "State BC/OBC";
