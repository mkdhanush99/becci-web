// Figma U7 — admin roles and the permission matrix ("proposed — awaiting BECCI Q15").
// Pure module (no server imports) so it is unit-testable and can be shown on U7 exactly as enforced.
export const ADMIN_ROLES = {
  super_admin: "Super admin",
  membership_officer: "Membership officer",
  moderator: "Moderator",
  data_steward: "Data steward",
  support: "Support",
  auditor: "Auditor",
  state_admin: "State administrator",
  district_admin: "District administrator",
} as const;
export type AdminRole = keyof typeof ADMIN_ROLES;
export const isAdminRole = (r: string): r is AdminRole => r in ADMIN_ROLES;
/** Roles limited to the states / districts assigned to them. Every other role is national. */
export const SCOPED_ROLES: AdminRole[] = ["state_admin", "district_admin"];
export const isScopedRole = (r: string) => (SCOPED_ROLES as string[]).includes(r);

// Access levels: "full" = act; "view" = read only; "own" = only own audit entries;
// "public" = public fields only; "reported" = reported items only; null = none.
export type Level = "full" | "view" | "own" | "public" | "reported" | null;
export type Capability =
  | "members.view" | "members.reveal" | "members.edit" | "members.delete" | "members.suspend" | "moderation" | "masterdata"
  | "enquiries" | "audit" | "admins" | "operations" | "system" | "config";

export const CAPABILITIES: { key: Capability; label: string }[] = [
  { key: "members.view", label: "View member list" },
  { key: "members.reveal", label: "Reveal sensitive field (with reason)" },
  { key: "members.edit", label: "Edit member details (with reason)" },
  { key: "members.delete", label: "Delete member account permanently (with reason)" },
  { key: "members.suspend", label: "Suspend / restore / deactivate" },
  { key: "moderation", label: "Moderate content" },
  { key: "masterdata", label: "Edit master data" },
  { key: "enquiries", label: "Enquiry oversight (metadata only)" },
  { key: "audit", label: "View audit log" },
  { key: "admins", label: "Manage admin users" },
  { key: "operations", label: "Membership operations (applications, programmes)" },
  { key: "system", label: "System monitoring (errors, jobs, health)" },
  { key: "config", label: "System configuration (switch member features, onboarding steps and questions on or off)" },
];

const M: Record<Capability, Record<AdminRole, Level>> = {
  "members.view":    { super_admin: "full", membership_officer: "full", moderator: "public", data_steward: null, support: "full", auditor: "view", state_admin: "full", district_admin: "full" },
  "members.reveal":  { super_admin: "full", membership_officer: "full", moderator: null, data_steward: null, support: null, auditor: null, state_admin: "full", district_admin: "full" },
  "members.edit":    { super_admin: "full", membership_officer: "full", moderator: null, data_steward: null, support: null, auditor: null, state_admin: null, district_admin: null },
  "members.delete":  { super_admin: "full", membership_officer: null, moderator: null, data_steward: null, support: null, auditor: null, state_admin: null, district_admin: null },
  "members.suspend": { super_admin: "full", membership_officer: "full", moderator: null, data_steward: null, support: null, auditor: null, state_admin: "full", district_admin: null },
  moderation:        { super_admin: "full", membership_officer: null, moderator: "full", data_steward: null, support: null, auditor: "view", state_admin: null, district_admin: null },
  masterdata:        { super_admin: "full", membership_officer: null, moderator: null, data_steward: "full", support: null, auditor: "view", state_admin: null, district_admin: null },
  enquiries:         { super_admin: "full", membership_officer: null, moderator: "reported", data_steward: null, support: null, auditor: "view", state_admin: null, district_admin: null },
  audit:             { super_admin: "full", membership_officer: "own", moderator: "own", data_steward: "own", support: "own", auditor: "full", state_admin: "own", district_admin: "own" },
  admins:            { super_admin: "full", membership_officer: null, moderator: null, data_steward: null, support: null, auditor: "view", state_admin: null, district_admin: null },
  operations:        { super_admin: "full", membership_officer: "full", moderator: null, data_steward: null, support: null, auditor: null, state_admin: "full", district_admin: "full" },
  system:            { super_admin: "full", membership_officer: null, moderator: null, data_steward: null, support: null, auditor: "view", state_admin: null, district_admin: null },
  config:            { super_admin: "full", membership_officer: null, moderator: null, data_steward: null, support: null, auditor: "view", state_admin: null, district_admin: null },
};

export const level = (role: string, cap: Capability): Level => (isAdminRole(role) ? M[cap][role] : null);
/** May see the area at all (any non-null level). */
export const canSee = (role: string, cap: Capability) => level(role, cap) !== null;
/** May change things in the area (full only). */
export const canAct = (role: string, cap: Capability) => level(role, cap) === "full";

export function matrixCell(l: Level): string {
  return l === "full" ? "✓" : l === "view" ? "View" : l === "own" ? "Own" : l === "public" ? "Public fields" : l === "reported" ? "Reported only" : "—";
}
export const matrix = () => CAPABILITIES.filter((c) => c.key !== "operations").map((c) => ({ ...c, cells: (Object.keys(ADMIN_ROLES) as AdminRole[]).map((r) => M[c.key][r]) }));
