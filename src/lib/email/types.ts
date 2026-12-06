// BECCI communication system — shared types. Pure module (unit-testable).
export type Category =
  | "security" | "otp" | "account" | "membership" | "passport" | "referrals" | "networking"
  | "marketplace" | "partnerships" | "events" | "meetings" | "support" | "digest" | "announcements" | "admin" | "enquiries" | "invoices";

export type Rendered = { subject: string; preview: string; html: string; text: string };
export type Recipient = { email: string; name?: string; memberId?: string };
