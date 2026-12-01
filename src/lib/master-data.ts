import "server-only";
// Figma U4 — master data lists used across registration and profiles.
// Communities and membership categories are stored in the database and editable here.
// The other lists ship with the release (read-only): a versioned, publishable store is pending BECCI decision Q6.
import { db } from "./db";
import { ROLES } from "./bdp";
import { CONSTITUTIONS, REGISTRATIONS, TAXONOMY } from "./business";
import { OFFER, SEEK, AVAILABILITY } from "./presence";
import { DISTRICTS, INDIAN_STATES } from "./regform";
import { FEATURES, STATES, classification } from "./org";

export type MasterRow = { value: string; code?: string; detail?: string; enabled: boolean };
export type MasterList = { key: string; title: string; editable: boolean; editHref?: string; note: string; rows: () => Promise<MasterRow[]> };

const ro = (rows: MasterRow[]) => async () => rows;
export const MASTER_LISTS: MasterList[] = [
  { key: "states", title: "States and districts", editable: false, note: "Districts are listed for launch states; others are typed freely.", rows: ro(INDIAN_STATES.map((s) => ({ value: s, detail: DISTRICTS[s] ? `${DISTRICTS[s].length} districts` : "Free text", enabled: true }))) },
  { key: "communities", title: "Communities (by state)", editable: true, editHref: "/admin/castes", note: "Stored in the database. Deactivating hides the option for new entries; existing member data is kept.",
    rows: async () => (await db.community.findMany({ orderBy: [{ state: "asc" }, { name: "asc" }] })).map((c) => ({ value: c.name, code: STATES[c.state as keyof typeof STATES] ?? c.state, detail: classification(c), enabled: c.active })) },
  { key: "roles", title: "Professions and roles", editable: false, note: "Retired is a client-approved MVP role (decision Q6).", rows: ro(ROLES.map((r) => ({ value: r.title, code: r.key.slice(0, 3).toUpperCase(), detail: r.description, enabled: true }))) },
  { key: "industries", title: "Industries and categories", editable: false, note: "Members can suggest a category from the Business builder.", rows: ro(TAXONOMY.flatMap((g) => g.items.map((i) => ({ value: i, detail: g.group, enabled: true })))) },
  { key: "constitution", title: "Constitution types", editable: false, note: "", rows: ro(CONSTITUTIONS.map((c) => ({ value: c, enabled: true }))) },
  { key: "registrations", title: "Registrations", editable: false, note: "Numbers are stored encrypted; PAN is never shown publicly.", rows: ro(REGISTRATIONS.map((r) => ({ value: r.label, code: r.key.toUpperCase(), detail: `Format: ${r.example}`, enabled: true }))) },
  { key: "offer-seek", title: "Networking: offer / seek", editable: false, note: "", rows: ro([...OFFER.map((v) => ({ value: v, detail: "Offer", enabled: true })), ...SEEK.map((v) => ({ value: v, detail: "Seek", enabled: true })), ...AVAILABILITY.map((v) => ({ value: v, detail: "Availability", enabled: true }))]) },
  { key: "genders", title: "Genders", editable: false, note: "", rows: ro(["Female", "Male", "Other", "Prefer not to say"].map((v) => ({ value: v, enabled: true }))) },
  { key: "visibility", title: "Visibility defaults", editable: false, note: "Contact details default to masked; Aadhaar and community documents are never public.", rows: ro([
    { value: "Public", detail: "Anyone with the Passport link", enabled: true }, { value: "Members", detail: "Signed-in BECCI members", enabled: true },
    { value: "On request", detail: "Shared after the member approves", enabled: true }, { value: "Private", detail: "Only the member", enabled: true }, { value: "Never shown", detail: "Sensitive identifiers", enabled: true }]) },
  { key: "categories", title: "Membership categories & access", editable: true, editHref: "/admin/categories", note: "Stored in the database. Feature access is enforced on the server.",
    rows: async () => (await db.category.findMany({ orderBy: { id: "asc" } })).map((c) => ({ value: c.name, code: `₹${c.fee}`, detail: c.features.split(",").filter(Boolean).map((f) => FEATURES[f] ?? f).join(", ") || "No features", enabled: true })) },
];
