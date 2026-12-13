// Member communication preferences (docs/BECCI_NOTIFICATION_MATRIX.md). Pure helpers + typed shape.
import type { Category } from "./types";

export const PREF_CATEGORIES: { key: Category; label: string; help: string; mandatory?: boolean; defaultOn: boolean }[] = [
  { key: "security", label: "Security alerts", help: "Sign-in changes, recovery and access changes", mandatory: true, defaultOn: true },
  { key: "otp", label: "Verification codes", help: "Codes you request by email", mandatory: true, defaultOn: true },
  { key: "account", label: "Account and application status", help: "Application decisions, suspension, notices about removed content", mandatory: true, defaultOn: true },
  { key: "support", label: "Support tickets", help: "Replies to tickets you raised", mandatory: true, defaultOn: true },
  { key: "membership", label: "Membership updates", help: "Renewals and certificates", defaultOn: true },
  { key: "passport", label: "Passport updates", help: "Your Passport link, publication and QR code", defaultOn: true },
  { key: "referrals", label: "Referral updates", help: "Referrals you give or receive", defaultOn: true },
  { key: "networking", label: "Networking updates", help: "Connection requests and acceptances", defaultOn: true },
  { key: "enquiries", label: "Passport enquiries", help: "New enquiries from people who found your Passport", defaultOn: true },
  { key: "marketplace", label: "Marketplace updates", help: "Enquiries and quotations", defaultOn: true },
  { key: "partnerships", label: "Partnership updates", help: "Responses to your requirements and partnerships", defaultOn: true },
  { key: "meetings", label: "Meetings and visitors", help: "Invitations, changes and entry passes", defaultOn: true },
  { key: "events", label: "Event reminders", help: "Reminders for events you registered for", defaultOn: true },
  { key: "digest", label: "Weekly activity digest", help: "One email a week summarising routine activity", defaultOn: false },
  { key: "announcements", label: "BECCI announcements", help: "News and events — needs your communication consent", defaultOn: false },
];

export type EmailPrefs = { categories?: Partial<Record<Category, boolean>>; quietHours?: boolean };

export function allows(prefs: EmailPrefs | undefined, c: Category, consentComms: boolean): { ok: boolean; why?: string } {
  const def = PREF_CATEGORIES.find((p) => p.key === c);
  if (!def || def.mandatory || c === "admin") return { ok: true };
  if (c === "announcements" && !consentComms) return { ok: false, why: "no marketing consent" };
  const on = prefs?.categories?.[c] ?? def.defaultOn;
  return on ? { ok: true } : { ok: false, why: `member turned off ${c}` };
}

/** Quiet hours 21:00–08:00 IST for optional categories (the in-app notification still appears; the digest picks it up). */
export function inQuietHours(now = new Date()) {
  const h = (now.getUTCHours() + 5 + (now.getUTCMinutes() + 30 >= 60 ? 1 : 0)) % 24;
  return h >= 21 || h < 8;
}
