import "server-only";
// Derived, privacy-safe view of the signed-in member for the portal (dashboard, shell, completion).
// Registration, membership and verification are reported separately — never conflated.
import { db } from "./db";
import { registrationId, roleTitle, type RoleKey } from "./bdp";
import { PROFILE_SCHEMAS, profileQueue } from "./profiles";
import type { Tone } from "@/design/ui";

type M = { id: string; name: string; status: string; tempNo: number | null; submittedAt: Date | null; createdAt: Date; data: string };

export function membershipLabel(status: string): { label: string; tone: Tone } {
  if (["SUBMITTED", "UNDER_VERIFICATION", "RECOMMENDED", "TEMPORARY"].includes(status)) return { label: "Pending BECCI approval", tone: "warning" };
  if (["CLARIFICATION", "DOCS_REQUIRED"].includes(status)) return { label: "Action needed", tone: "error" };
  if (status === "APPROVED") return { label: "Approved — choose a category", tone: "info" };
  if (status === "ACTIVE") return { label: "Active member", tone: "success" };
  if (status === "REJECTED") return { label: "Not approved", tone: "error" };
  if (status === "HOLD") return { label: "Suspended", tone: "error" };
  if (status === "EXPIRED") return { label: "Expired", tone: "neutral" };
  return { label: "Not submitted", tone: "neutral" };
}

export type RoleProgress = { role: RoleKey; title: string; primary: boolean; pct: number; done: number; total: number; nextHref: string | null; nextStep: string | null };

export function memberView(m: M) {
  const data = JSON.parse(m.data || "{}");
  const reg = data.reg ?? {};
  const bdp = data.bdp ?? {};
  const roles: RoleKey[] = bdp.roles ?? [];
  const primary: string = bdp.primaryRole ?? "";
  const profiles = (bdp.profiles ?? {}) as Record<string, { done?: string[] }>;
  const queue = profileQueue(roles, primary);
  const roleProgress: RoleProgress[] = [primary, ...roles.filter((r) => r !== primary)].filter(Boolean).map((r) => {
    const schema = PROFILE_SCHEMAS[r as RoleKey];
    const steps = schema?.steps ?? [];
    const done = steps.filter((s) => profiles[r]?.done?.includes(s.key)).length;
    const nextIdx = steps.findIndex((s) => !profiles[r]?.done?.includes(s.key));
    return {
      role: r as RoleKey, title: roleTitle(r), primary: r === primary, total: steps.length, done,
      pct: steps.length ? Math.round((done / steps.length) * 100) : 0, // business role: completed in the Business builder
      nextHref: nextIdx >= 0 && schema ? `/onboarding/${r}?step=${nextIdx + 1}` : null,
      nextStep: nextIdx >= 0 ? steps[nextIdx].nav : null,
    };
  });
  // Profile completion: basics (registered) 20% + roles chosen 20% + role profiles 60%.
  const profSteps = queue.reduce((a, r) => a + (PROFILE_SCHEMAS[r]?.steps.length ?? 0), 0);
  const profDone = roleProgress.filter((p) => queue.includes(p.role)).reduce((a, p) => a + p.done, 0);
  const completion = Math.round(20 + (roles.length ? 20 : 0) + (profSteps ? (profDone / profSteps) * 60 : roles.length ? 60 : 0));
  const resume = roleProgress.find((p) => queue.includes(p.role) && p.nextHref) ?? null;
  return {
    firstName: (reg.firstName as string) || m.name.split(" ")[0],
    registrationId: registrationId(m.tempNo, reg.state ?? "", m.submittedAt ?? m.createdAt),
    registered: !!m.tempNo,
    membership: membershipLabel(m.status),
    roles, primary, roleProgress, completion, resume,
    hasBusinessRole: roles.includes("business"),
    newRegistrant: !roles.length || profDone === 0,
  };
}

export async function recentActivity(memberId: string) {
  const [notes, sessions] = await Promise.all([
    db.notification.findMany({ where: { memberId }, orderBy: { createdAt: "desc" }, take: 5 }),
    db.session.findMany({ where: { memberId }, orderBy: { createdAt: "desc" }, take: 3 }),
  ]);
  const device = (ua: string) => /android/i.test(ua) ? "Android" : /iphone|ipad/i.test(ua) ? "iPhone" : /windows/i.test(ua) ? "Windows" : /mac/i.test(ua) ? "Mac" : "a browser";
  return [
    ...notes.map((n) => ({ at: n.createdAt, text: n.title, unread: !n.readAt })),
    ...sessions.slice(1).map((s) => ({ at: s.createdAt, text: `Signed in on ${device(s.device)}`, unread: false })),
  ].sort((a, b) => +b.at - +a.at).slice(0, 4);
}

export function ago(d: Date) {
  const s = (Date.now() - d.getTime()) / 1000;
  if (s < 60) return "Just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} hour${s < 7200 ? "" : "s"} ago`;
  if (s < 172800) return "Yesterday";
  if (s < 604800) return `${Math.floor(s / 86400)} days ago`;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export function greeting() {
  const h = Number(new Intl.DateTimeFormat("en-IN", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date()));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}
