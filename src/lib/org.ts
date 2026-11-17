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
  OTP_PENDING: { label: "OTP Pending", msg: "Verify your mobile number to submit your application." },
  TEMPORARY: { label: "Temporary Member", msg: "Thank you. Your application is received and waiting for verification." },
  DOCS_REQUIRED: { label: "Additional Documents Required", msg: "Our verification team needs more documents. See the note below." },
  UNDER_VERIFICATION: { label: "Under Verification", msg: "Our team is reviewing your community certificate and details." },
  APPROVED: { label: "Approved", msg: "Your application is approved. Complete the membership formalities to activate." },
  REJECTED: { label: "Rejected", msg: "We could not approve your application. See the note below." },
  ACTIVE: { label: "Active Member", msg: "Welcome to BECCI. Your membership is active." },
  HOLD: { label: "Membership on Hold", msg: "Your membership is on hold pending review. You will be told the concern and given time to respond." },
  CANCELLED: { label: "Cancelled", msg: "This membership has been cancelled." },
};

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
