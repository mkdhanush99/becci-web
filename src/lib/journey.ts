import "server-only";
// The six-step Digital Passport journey (Basic details → OTP → Profession → Details → Digital presence → Verify & badge)
// plus the separate membership application. Every "done" flag is read from saved records; nothing is assumed.
import { db } from "./db";
import { memberView } from "./member-view";
import { primaryBusiness } from "./business-server";
import { bizCompletion } from "./business";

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
  const v = memberView(m, pb ? { id: pb.id, name: pb.name, ...bizCompletion(pb.name, pb.d), catalogue, website: !!pb.d.website && pb.d.websiteVis !== "private", photos: (pb.d.albums ?? []).reduce((n, a) => n + a.photos.length, 0), hours: !!pb.d.hours, locations: (pb.d.locations?.length ?? 0) > 0 } : null);
  const profileDone = v.roleProgress.length > 0 && v.roleProgress.every((p) => p.pct >= 100);
  const nextRole = v.roleProgress.find((p) => p.nextHref);
  const presence = v.sections.find((s) => s.key === "presence")?.done ?? false;
  const steps: JourneyStep[] = [
    { n: 1, key: "basic", title: "Basic registration", sub: "Name, contact, address and community", done: v.registered, href: null, cta: "" },
    { n: 2, key: "otp", title: "OTP verification", sub: "Mobile number confirmed", done: v.registered, href: null, cta: "" },
    { n: 3, key: "profession", title: "Select your profession", sub: v.roles.length ? v.roleProgress.map((p) => p.title).join(", ") : "Business, student, homemaker, professional…", done: v.roles.length > 0, href: "/onboarding/profession", cta: v.roles.length ? "Change" : "Choose" },
    { n: 4, key: "details", title: "Profession-specific details", sub: nextRole?.nextStep ? `Next: ${nextRole.nextStep}` : "Details for each of your roles", done: profileDone, href: v.roles.length ? nextRole?.nextHref ?? null : "/onboarding/profession", cta: "Continue" },
    { n: 5, key: "presence", title: "Expand your digital presence", sub: "Website and social media links", done: presence, href: "/presence", cta: presence ? "Edit" : "Add links" },
    { n: 6, key: "verify", title: "Verification & badge", sub: verified ? `${verified} business registration${verified === 1 ? "" : "s"} verified by BECCI` : "Verify your business registrations with BECCI", done: verified > 0, href: "/verification", cta: verified ? "View" : "Start" },
  ];
  const next = steps.find((s) => !s.done && s.href) ?? null;
  const remaining = v.sections.filter((s) => s.weight > 0 && !s.done && s.href).slice(0, 4);
  return { view: v, steps, next, remaining, completion: v.completion, membership: membershipState(m.status), stepsDone: steps.filter((s) => s.done).length };
}
