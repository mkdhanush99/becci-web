import "server-only";
// The member journey (client spec): 1 basic registration → 2 mobile OTP → 3 welcome → 4 professional profile →
// 5 social media & digital presence → 6 KYC/KYB (optional) → 7 upgrade membership. Registration is separate from
// membership admission. Every "done" flag is read from saved records; nothing is assumed.
import { db } from "./db";
import { memberView } from "./member-view";
import { primaryBusiness } from "./business-server";
import { bizCompletion } from "./business";
import { getOff } from "./visibility-server";

export type JourneyStep = { n: number; key: string; title: string; sub: string; done: boolean; href: string | null; cta: string };
export type MembershipState = "not_applied" | "pending" | "action" | "approved" | "active" | "closed";

export function membershipState(status: string): MembershipState {
  if (status === "TEMPORARY") return "not_applied";
  if (["SUBMITTED", "UNDER_VERIFICATION", "RECOMMENDED"].includes(status)) return "pending";
  if (["CLARIFICATION", "DOCS_REQUIRED"].includes(status)) return "action";
  if (status === "APPROVED") return "approved";
  if (status === "ACTIVE") return "active";
  return "closed";
}

export async function loadJourney(m: { id: string; name: string; status: string; tempNo: number | null; submittedAt: Date | null; createdAt: Date; data: string }) {
  const pb = await primaryBusiness(m.id);
  const [catalogue, verified] = await Promise.all([
    pb ? db.catalogueItem.count({ where: { businessId: pb.id, visibility: { not: "private" } } }) : 0,
    db.verificationRequest.count({ where: { memberId: m.id, status: "approved" } }),
  ]);
  const v = memberView(m, pb ? { id: pb.id, name: pb.name, ...bizCompletion(pb.name, pb.d), catalogue, website: !!pb.d.website && pb.d.websiteVis !== "private", photos: (pb.d.albums ?? []).reduce((n, a) => n + a.photos.length, 0), hours: !!pb.d.hours, locations: (pb.d.locations?.length ?? 0) > 0 } : null, await getOff());
  const profileDone = v.roleProgress.length > 0 && v.roleProgress.every((p) => p.pct >= 100);
  const nextRole = v.roleProgress.find((p) => p.nextHref);
  const presence = v.sections.find((s) => s.key === "presence")?.done ?? false;
  const data = (() => { try { return JSON.parse(m.data || "{}"); } catch { return {}; } })();
  const kyc = !!(data.reg?.kyc?.verified || data.kyc?.verified);
  const biz = v.roles.includes("business");
  const verifyDone = kyc && (!biz || verified > 0);
  const membership = membershipState(m.status);
  const applied = membership !== "not_applied";
  const all: JourneyStep[] = [
    { n: 1, key: "basic", title: "Basic registration", sub: "Personal details, address, caste and profession", done: v.registered, href: null, cta: "" },
    { n: 2, key: "otp", title: "Mobile OTP verification", sub: "Mobile number confirmed", done: v.registered, href: null, cta: "" },
    { n: 3, key: "welcome", title: "Welcome", sub: "Registration confirmed · Digital Passport created", done: v.registered, href: null, cta: "" },
    { n: 4, key: "profile", title: "Professional profile", sub: nextRole?.nextStep ? `Next: ${nextRole.nextStep}` : v.roles.length ? v.roleProgress.map((p) => p.title).join(", ") : "Questions for your profession", done: profileDone, href: v.roles.length ? nextRole?.nextHref ?? "/onboarding/profession" : "/onboarding/profession", cta: "Continue" },
    { n: 5, key: "presence", title: "Social media & digital presence", sub: "Website, social media and business links", done: presence, href: "/onboarding/presence", cta: presence ? "Edit" : "Add links" },
    { n: 6, key: "verify", title: biz ? "Verify identity and business" : "Verify identity", sub: verifyDone ? "Verified" : "Optional until you apply for membership", done: verifyDone, href: "/onboarding/verify", cta: verifyDone ? "View" : "Verify" },
    { n: 7, key: "membership", title: "Upgrade membership", sub: membership === "approved" ? "Approved — choose your plan and pay" : applied ? "Membership application made" : "Apply for BECCI membership", done: applied, href: membership === "approved" ? "/upgrade" : "/apply", cta: membership === "approved" ? "Pay" : applied ? "View" : "Upgrade" },
  ];
  // Steps BECCI has switched off (System configuration) are left out of the journey.
  const off = await getOff();
  const ONB: Record<string, string> = { profile: "onb:profile", presence: "onb:presence", verify: "onb:verify" };
  const steps = all.filter((s) => !ONB[s.key] || !off.has(ONB[s.key]));
  const next = steps.find((s) => !s.done && s.href) ?? null;
  const remaining = v.sections.filter((s) => s.weight > 0 && !s.done && s.href).slice(0, 4);
  return { view: v, steps, next, remaining, completion: v.completion, membership, stepsDone: steps.filter((s) => s.done).length };
}

/** Onboarding rail ticks (Profile, Presence, KYC/KYB, Membership), read from saved records, never from which page is open. */
export async function onboardingDone(m: Parameters<typeof loadJourney>[0]): Promise<boolean[]> {
  const j = await loadJourney(m);
  const primaryDone = (j.view.roleProgress[0]?.pct ?? 0) >= 100;
  const d = (k: string) => j.steps.find((s) => s.key === k)?.done ?? true; // a switched-off step is not shown
  return [primaryDone, d("presence"), d("verify"), d("membership")];
}
