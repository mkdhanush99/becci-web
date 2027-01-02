import "server-only";
// Derived, privacy-safe view of the signed-in member for the portal (dashboard, shell, completion).
// Registration, membership and verification are reported separately — never conflated.
import { db } from "./db";
import { registrationId, roleTitle, type RoleKey } from "./bdp";
import { PROFILE_SCHEMAS, profileQueue } from "./profiles";
import { schemaFor } from "./visibility";
import type { Tone } from "@/design/ui";

type M = { id: string; name: string; status: string; tempNo: number | null; submittedAt: Date | null; createdAt: Date; data: string };

export function membershipLabel(status: string): { label: string; tone: Tone } {
  if (status === "TEMPORARY") return { label: "Membership not applied", tone: "neutral" };
  if (["SUBMITTED", "UNDER_VERIFICATION", "RECOMMENDED"].includes(status)) return { label: "Pending BECCI approval", tone: "warning" };
  if (["CLARIFICATION", "DOCS_REQUIRED"].includes(status)) return { label: "Action needed", tone: "error" };
  if (status === "APPROVED") return { label: "Approved — pay to activate", tone: "info" };
  if (status === "ACTIVE") return { label: "Active member", tone: "success" };
  if (status === "REJECTED") return { label: "Not approved", tone: "error" };
  if (status === "HOLD") return { label: "Suspended", tone: "error" };
  if (status === "EXPIRED") return { label: "Expired", tone: "neutral" };
  return { label: "Not submitted", tone: "neutral" };
}

export type RoleProgress = { role: RoleKey; title: string; primary: boolean; pct: number; done: number; total: number; nextHref: string | null; nextStep: string | null };

export type BizSummary = { id: string; name: string; pct: number; core: boolean; catalogue?: number; website?: boolean; photos?: number; hours?: boolean; locations?: boolean } | null;

/** `off`: switched-off steps/questions (System configuration) do not count towards completion. */
export function memberView(m: M, biz: BizSummary = null, off: ReadonlySet<string> = new Set()) {
  const data = JSON.parse(m.data || "{}");
  const reg = data.reg ?? {};
  const bdp = data.bdp ?? {};
  const roles: RoleKey[] = bdp.roles ?? [];
  const primary: string = bdp.primaryRole ?? "";
  const profiles = (bdp.profiles ?? {}) as Record<string, { done?: string[] }>;
  const queue = profileQueue(roles, primary);
  const roleProgress: RoleProgress[] = [primary, ...roles.filter((r) => r !== primary)].filter(Boolean).map((r) => {
    const schema = PROFILE_SCHEMAS[r as RoleKey] ? schemaFor(r, off) : undefined;
    const steps = schema?.steps ?? [];
    const done = steps.filter((s) => profiles[r]?.done?.includes(s.key)).length;
    const nextIdx = steps.findIndex((s) => !profiles[r]?.done?.includes(s.key));
    return {
      role: r as RoleKey, title: roleTitle(r), primary: r === primary, total: steps.length, done,
      pct: r === "business" ? (biz?.pct ?? 0) : steps.length ? Math.round((done / steps.length) * 100) : 0, // business role: Business builder
      nextHref: r === "business" ? (biz ? (biz.core ? null : `/businesses/${biz.id}/identity`) : "/businesses/new") : nextIdx >= 0 && schema ? `/onboarding/${r}?step=${nextIdx + 1}` : null,
      nextStep: r === "business" ? (biz ? (biz.core ? null : "Business details") : "Add your business") : nextIdx >= 0 ? steps[nextIdx].nav : null,
    };
  });
  const links = (Array.isArray(bdp.presence) ? bdp.presence : []) as { vis?: string }[];
  const net = (bdp.networking ?? {}) as { offer?: string[]; seek?: string[] };
  const extra = { credentials: (Array.isArray(bdp.credentials) ? bdp.credentials : []).length > 0, presence: links.some((l) => l.vis !== "private") || !!biz?.website, networking: (net.offer?.length ?? 0) + (net.seek?.length ?? 0) > 0 };
  const sections = completionSections(roles, roleProgress, !!m.tempNo, biz, extra);
  const counted = sections.filter((x) => x.weight > 0);
  const total = counted.reduce((a, x) => a + x.weight, 0);
  const completion = total ? Math.round((counted.filter((x) => x.done).reduce((a, x) => a + x.weight, 0) / total) * 100) : 0;
  const profDone = roleProgress.reduce((a, p) => a + p.done, 0);
  const resume = roleProgress.find((p) => queue.includes(p.role) && p.nextHref) ?? null;
  return {
    firstName: (reg.firstName as string) || m.name.split(" ")[0],
    registrationId: registrationId(m.tempNo, reg.state ?? "", m.submittedAt ?? m.createdAt),
    registered: !!m.tempNo,
    membership: membershipLabel(m.status),
    roles, primary, roleProgress, completion, sections, resume,
    hasBusinessRole: roles.includes("business"), business: biz,
    newRegistrant: !roles.length || profDone === 0,
  };
}

// Figma T2 — weighted sections counted only when they apply to the member's roles.
// Weights are the Figma proposal ("for BECCI to confirm, PRD §11"); verification never affects completion.
export type Section = { key: string; title: string; appliesTo: string; weight: number; done: boolean; href: string | null; notCounted?: boolean };
export function completionSections(roles: string[], rp: RoleProgress[], registered: boolean, biz: BizSummary = null, extra: { credentials?: boolean; presence?: boolean; networking?: boolean } = {}): Section[] {
  const hasBiz = roles.includes("business");
  const out: Section[] = [
    { key: "basic", title: "Basic details", appliesTo: "All roles", weight: 15, done: registered, href: null },
    { key: "roles", title: "Roles and aspirations", appliesTo: "All roles", weight: 10, done: roles.length > 0, href: "/onboarding/profession" },
  ];
  for (const p of rp.filter((x) => x.role !== "business")) {
    out.push({ key: `role-${p.role}`, title: `${p.title} profile`, appliesTo: p.title, weight: 15, done: p.total > 0 && p.done === p.total, href: p.nextHref ?? `/onboarding/${p.role}` });
  }
  const bizSections: [string, string, number][] = [["business", "Business identity", 15], ["catalogue", "Catalogue", 15], ["hours", "Operating hours", 5], ["locations", "Locations", 5], ["gallery", "Gallery", 10]];
  for (const [key, title, w] of bizSections) out.push({
    key, title, appliesTo: hasBiz ? "Business owner" : "Business owner only — not counted", weight: hasBiz ? w : 0, notCounted: !hasBiz,
    done: (key === "business" && !!biz?.core) || (key === "catalogue" && (biz?.catalogue ?? 0) > 0) || (key === "gallery" && (biz?.photos ?? 0) > 0) || (key === "hours" && !!biz?.hours) || (key === "locations" && !!biz?.locations),
    href: !hasBiz ? null : key === "business" ? (biz ? `/businesses/${biz.id}/identity` : "/businesses/new") : biz && ["catalogue", "hours", "locations", "gallery"].includes(key) ? `/businesses/${biz.id}/${key}` : null,
  });
  out.push(
    { key: "credentials", title: "Credentials", appliesTo: "All roles", weight: 5, done: !!extra.credentials, href: "/profile/credentials" },
    { key: "presence", title: "Digital presence", appliesTo: "All roles", weight: 10, done: !!extra.presence, href: "/presence" },
    { key: "networking", title: "Networking preferences", appliesTo: "All roles", weight: 10, done: !!extra.networking, href: "/networking" },
  );
  if (!roles.includes("student")) out.push({ key: "education", title: "Education", appliesTo: "Student only — not counted", weight: 0, done: false, href: null, notCounted: true });
  return out;
}

export async function recentActivity(memberId: string) {
  // Notifications only: sign-ins live in Settings › Security, not in a business feed.
  const notes = await db.notification.findMany({ where: { memberId }, orderBy: { createdAt: "desc" }, take: 12 });
  const out: { at: Date; text: string; unread: boolean; href?: string; n: number }[] = [];
  for (const n of notes) {
    const prev = out[out.length - 1];
    // Collapse back-to-back repeats of the same update.
    if (prev && prev.text === n.title) { prev.n += 1; prev.unread ||= !n.readAt; continue; }
    out.push({ at: n.createdAt, text: n.title, unread: !n.readAt, href: n.link && n.link.startsWith("/") && !n.link.startsWith("//") ? n.link : undefined, n: 1 });
  }
  return out.slice(0, 4);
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
