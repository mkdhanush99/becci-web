// BECCI Digital Passport domain constants (roles, aspirations, IDs). Shared by member UI, admin and API.
import type { IconName } from "@/design/icon-data";

export type RoleKey = "business" | "professional" | "student" | "homemaker" | "salaried" | "artisan" | "retired" | "other";

// Figma B1 "What do you do?" — order and copy as designed. Retired: client-approved MVP role (Figma note: decision Q6).
export const ROLES: { key: RoleKey; title: string; description: string; icon: IconName }[] = [
  { key: "business", title: "Business owner / Entrepreneur", description: "Run or co-own an enterprise", icon: "building" },
  { key: "professional", title: "Self-employed / Professional", description: "Practise a profession or trade", icon: "briefcase" },
  { key: "student", title: "Student", description: "In school, college or training", icon: "graduation-cap" },
  { key: "homemaker", title: "Homemaker", description: "Running or planning a home-based activity", icon: "home" },
  { key: "salaried", title: "Salaried", description: "Employed by an organisation", icon: "id-card" },
  { key: "artisan", title: "Artisan / Traditional occupation", description: "Craft, handloom, traditional skills", icon: "hammer" },
  { key: "retired", title: "Retired", description: "Experience, mentoring and advisory", icon: "clock" },
  { key: "other", title: "Other", description: "Describe in your own words", icon: "more" },
];
export const roleTitle = (k: string) => ROLES.find((r) => r.key === k)?.title.split(" / ")[0] ?? k;
/** Homemaker is an "only" role: it cannot be combined with business or any other role (BECCI review, 2026-12-12). */
export const HOMEMAKER_ONLY = "Homemaker can't be combined with other roles. Choose Homemaker on its own, or remove it.";
export const exclusiveToggle = (sel: string[], k: string): string[] =>
  sel.includes(k) ? sel.filter((x) => x !== k) : k === "homemaker" ? ["homemaker"] : [...sel.filter((x) => x !== "homemaker"), k];
export const isRole = (k: string): k is RoleKey => ROLES.some((r) => r.key === k);
/** Where the professional profile for a role is filled in (step 4 of the member journey). */
export const profileHref = (role: string | undefined) => (!role || !isRole(role) ? "/onboarding/profession" : role === "business" ? "/businesses/new" : `/onboarding/${role}`);

// Figma B2 "What would help you most from BECCI?" — groups shown depend on chosen roles.
export const ASPIRATION_GROUPS: { title: string; roles: RoleKey[] | "all"; options: string[] }[] = [
  { title: "Grow the business", roles: ["business", "professional", "artisan", "homemaker"], options: ["Business development", "Customers and market access", "Marketing and branding", "Expansion", "Franchise opportunities"] },
  { title: "Finance and schemes", roles: "all", options: ["Loans and finance guidance", "Government schemes", "Equipment finance", "Formalisation and registration"] },
  { title: "Start something", roles: ["student", "homemaker", "salaried", "retired", "other"], options: ["Start a business", "Business idea validation", "Incubation support", "Side business"] },
  { title: "People and skills", roles: "all", options: ["Mentoring", "Networking", "Skills and training", "Hiring", "Career guidance", "Give back as a mentor"] },
];

// Registration ID shown in Figma A4: BDP-TS-2026-000184
const STATE_CODE: Record<string, string> = { Telangana: "TS", "Andhra Pradesh": "AP", Karnataka: "KA", "Tamil Nadu": "TN", Maharashtra: "MH", Delhi: "DL", Kerala: "KL" };
export function registrationId(tempNo: number | null | undefined, state: string, at: Date) {
  if (!tempNo) return "";
  const code = STATE_CODE[state] ?? (state.replace(/[^A-Za-z]/g, "").slice(0, 2).toUpperCase() || "IN");
  return `BDP-${code}-${at.getFullYear()}-${String(tempNo).padStart(6, "0")}`;
}

export const maskMobile = (m: string) => (m.length === 10 ? `+91 ${m.slice(0, 5)} •••${m.slice(8)}` : m);
export const fmtMobile = (m: string) => (m.length === 10 ? `+91 ${m.slice(0, 5)} ${m.slice(5)}` : m);

// Development-only test OTP. Never accepted when APP_ENV=production; requires explicit opt-in outside `next dev`.
export const TEST_OTP = "1234";
/** Test numbers (TEST_MOBILES, comma-separated) — only these accept the fixed 6-digit code in TEST_MOBILE_OTP, in
 * any environment. Every other number always gets a real SMS code. The fixed code is never 1234 and never logged. */
export function testMobiles(): string[] {
  return (process.env.TEST_MOBILES || "").split(/[\s,]+/).filter((m) => /^[6-9]\d{9}$/.test(m));
}
export const isTestMobile = (mobile: string) => testMobiles().includes(mobile);
export function testMobileCodeOk(mobile: string, code: string) {
  const fixed = (process.env.TEST_MOBILE_OTP || "").trim();
  return /^\d{6}$/.test(fixed) && isTestMobile(mobile) && code.trim() === fixed;
}
/** Hosts and the data folder of the live service: test codes never work against them, whatever APP_ENV says. */
const LIVE_HOSTS = ["member.becci.in", "admin.becci.in", "becci.in", "www.becci.in"];
const LIVE_DATA = "/becci-data/";
function touchesLive() {
  let host = "";
  try { host = new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost").hostname.toLowerCase(); } catch { return true; }
  const db = process.env.DATABASE_URL || "", up = process.env.UPLOAD_DIR || "";
  return LIVE_HOSTS.includes(host) || db.includes(LIVE_DATA) || up.includes(LIVE_DATA);
}
export function testOtpEnabled() {
  if (process.env.APP_ENV === "production") return false;
  if (touchesLive()) return false; // a staging build on the live domain or live data must never take 1234 / 000000
  return process.env.NODE_ENV === "development" || process.env.ALLOW_TEST_OTP === "true";
}
