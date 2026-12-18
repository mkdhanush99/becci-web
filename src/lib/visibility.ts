// System configuration: which member features, onboarding steps and profile questions are switched on.
// Pure module (no server imports): the admin page, the member shell and the onboarding flow all read the same list.
// Stored as one AppSetting row ("visibility") holding the keys that are switched OFF. Everything is on by default.
import { PROFILE_SCHEMAS, type PField, type PSchema } from "./profiles";
import type { RoleKey } from "./bdp";

export const VISIBILITY_KEY = "visibility";

export type VisItem = { key: string; label: string; hint?: string };
export type VisGroup = { id: string; title: string; items: VisItem[] };

/** Member portal sections. The key is the page address, so switching one off hides the menu entry and blocks the page. */
export const FEATURE_GROUPS: VisGroup[] = [
  { id: "inbox", title: "Inbox", items: [{ key: "/messages", label: "Messages" }, { key: "/enquiries", label: "Enquiries" }] },
  { id: "grow", title: "Grow", items: [
    { key: "/discover", label: "Opportunities & Schemes" }, { key: "/biz-connect", label: "Biz Connect" }, { key: "/referrals", label: "Referrals" },
    { key: "/requirements", label: "Requirements" }, { key: "/exchange", label: "Opportunity Exchange" }, { key: "/consortiums", label: "Consortiums" },
    { key: "/partnerships", label: "Partnerships" }, { key: "/connections", label: "Connections" }, { key: "/networking", label: "Networking" },
  ] },
  { id: "business", title: "My business", items: [
    { key: "/businesses", label: "Businesses" }, { key: "/invoices", label: "Invoices" }, { key: "/quotes", label: "Quotations" }, { key: "/meetings", label: "Meetings & events" },
    { key: "/visitors", label: "Visitors" }, { key: "/marketplace", label: "Marketplace" }, { key: "/financial-services", label: "Financial services" },
  ] },
  { id: "becci", title: "My BECCI", items: [
    { key: "/passport", label: "Digital Passport" }, { key: "/presence", label: "Digital presence" }, { key: "/impact", label: "Impact Ledger" },
    { key: "/growth-tracker", label: "Growth Tracker" }, { key: "/refer", label: "Invite to BECCI" }, { key: "/verification", label: "Verification" }, { key: "/certificate", label: "Membership certificate" },
  ] },
  { id: "community", title: "Community", items: [
    { key: "/chapters", label: "Chapters" }, { key: "/community", label: "Community" }, { key: "/opportunities", label: "BECCI opportunities" }, { key: "/innovation-hub", label: "Innovation hub" },
  ] },
];
/** Always on: switching these off would lock members out of their account or membership. */
export const CORE_FEATURES = ["Dashboard", "Notifications", "Profile & membership", "Membership plans", "Settings", "Support"];

/** Onboarding steps after the role choice, in order. Switched-off steps are skipped. */
export const ONBOARDING_STEPS: VisItem[] = [
  { key: "onb:aspirations", label: "Aspirations page", hint: "Shown only when a member opens it from their profile." },
  { key: "onb:profile", label: "Professional profile questions", hint: "The role questions (student, self-employed, salaried …). Individual questions can be switched off below." },
  { key: "onb:presence", label: "Social media & digital presence", hint: "Website and social links." },
  { key: "onb:verify", label: "Verify identity and business", hint: "DigiLocker, business check and community certificate." },
];

export const stepKey = (role: string, step: string) => `ps:${role}.${step}`;
export const fieldKey = (role: string, step: string, field: string) => `pf:${role}.${step}.${field}`;

/** Every key that can be switched, so saved settings never keep stale keys. */
export function allKeys(): Set<string> {
  const s = new Set<string>([...FEATURE_GROUPS.flatMap((g) => g.items.map((i) => i.key)), ...ONBOARDING_STEPS.map((i) => i.key)]);
  for (const sc of Object.values(PROFILE_SCHEMAS)) for (const st of sc!.steps) {
    s.add(stepKey(sc!.role, st.key));
    for (const f of st.fields) s.add(fieldKey(sc!.role, st.key, f.k));
  }
  return s;
}

const under = (path: string, base: string) => path === base || path.startsWith(`${base}/`);
/** The switched-off feature a page address belongs to, if any. */
export const offFeature = (path: string, off: ReadonlySet<string>) =>
  FEATURE_GROUPS.flatMap((g) => g.items).find((i) => off.has(i.key) && under(path, i.key)) ?? null;
/** True when a link (path with optional query) points into a switched-off feature. */
export const linkOff = (href: string, off: ReadonlySet<string>) => !!offFeature(href.split("?")[0], off);

/** A role's question set with switched-off steps and questions removed. Steps left with no questions are dropped. */
export function visibleSchema(schema: PSchema, off: ReadonlySet<string>): PSchema {
  const steps = schema.steps
    .filter((st) => !off.has(stepKey(schema.role, st.key)))
    .map((st) => ({ ...st, fields: st.fields.filter((f: PField) => !off.has(fieldKey(schema.role, st.key, f.k))) }))
    .filter((st) => st.fields.length > 0);
  return { ...schema, steps };
}
export const schemaFor = (role: string, off: ReadonlySet<string>) => {
  const s = PROFILE_SCHEMAS[role as RoleKey];
  return s ? visibleSchema(s, off) : undefined;
};

type Stage = "roles" | "aspirations" | "profile" | "presence" | "verify";
/** Where the onboarding flow goes after `stage`, skipping switched-off steps (and a role with no questions left). */
export function onboardingAfter(stage: Stage, off: ReadonlySet<string>, primary: string): string {
  const order: { stage: Stage; key: string; href: () => string | null }[] = [
    { stage: "profile", key: "onb:profile", href: () => {
      if (!primary) return null;
      if (primary === "business") return "/businesses/new";
      return (schemaFor(primary, off)?.steps.length ?? 0) > 0 ? `/onboarding/${primary}` : null;
    } },
    { stage: "presence", key: "onb:presence", href: () => "/onboarding/presence" },
    { stage: "verify", key: "onb:verify", href: () => "/onboarding/verify" },
  ];
  const from = stage === "roles" || stage === "aspirations" ? -1 : order.findIndex((o) => o.stage === stage);
  for (const o of order.slice(from + 1)) {
    if (off.has(o.key)) continue;
    const h = o.href();
    if (h) return h;
  }
  return "/apply";
}

/** Onboarding rail labels that are switched off (the rail drops them). */
export const railOff = (off: ReadonlySet<string>) =>
  [["onb:profile", "Profile"], ["onb:presence", "Presence"], ["onb:verify", "Verify (optional)"]].filter(([k]) => off.has(k)).map(([, l]) => l);
