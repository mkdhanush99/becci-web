// Admin edit of a member's record (U3 "Edit details"). Pure module: the field list, validation and the diff
// that the server action applies and audits. The member's own screens write the same places:
// Member columns, Member.data.reg (registration), Member.data.bdp.profiles[role] (role profiles), Business rows.
import { INDIAN_STATES, PROFESSIONS } from "./regform";
import { PROFILE_SCHEMAS, type PField } from "./profiles";
import type { RoleKey } from "./bdp";

export type EditField = { k: string; label: string; kind: "text" | "email" | "tel" | "date" | "select" | "textarea"; options?: string[]; optionLabels?: Record<string, string>; required?: boolean; max?: number; half?: boolean; hint?: string; sensitive?: boolean };
export type EditSection = { key: string; title: string; lead?: string; fields: EditField[] };

export const MEMBER_TYPE_LABELS: Record<string, string> = { INDIVIDUAL: "Individual", BUSINESS: "Business / Company", INSTITUTION: "Institution" };
export const GENDERS = ["Male", "Female", "Transgender", "Prefer not to disclose"];

/** Member-level sections. Community is edited separately (state + master list). */
export const CORE_SECTIONS: EditSection[] = [
  { key: "identity", title: "Identity", fields: [
    { k: "fullName", label: "Full name", kind: "text", required: true, max: 150, half: true, hint: "Shown on the membership certificate and the Passport." },
    { k: "relationName", label: "Father's / spouse's name", kind: "text", max: 150, half: true },
    { k: "dob", label: "Date of birth", kind: "date", half: true, sensitive: true },
    { k: "gender", label: "Gender", kind: "select", options: GENDERS, half: true },
  ] },
  { key: "contact", title: "Contact", lead: "The mobile number is how the member signs in. Changing it moves their sign-in to the new number.", fields: [
    { k: "mobile", label: "Mobile number (sign-in)", kind: "tel", required: true, half: true, sensitive: true },
    { k: "altMobile", label: "Alternate mobile", kind: "tel", half: true, sensitive: true },
    { k: "email", label: "Email", kind: "email", required: true, max: 120, half: true, sensitive: true },
  ] },
  { key: "address", title: "Residential address", lead: "Private. Never shown on the Passport or to other members.", fields: [
    { k: "address1", label: "House / street", kind: "text", max: 160, sensitive: true },
    { k: "address2", label: "Area / landmark", kind: "text", max: 160, sensitive: true },
    { k: "city", label: "Village / town / city", kind: "text", max: 80, half: true, sensitive: true },
    { k: "district", label: "District", kind: "text", max: 80, half: true },
    { k: "state", label: "State", kind: "select", options: INDIAN_STATES, half: true },
    { k: "pincode", label: "PIN code", kind: "text", max: 6, half: true, sensitive: true },
  ] },
  { key: "membership", title: "Registration type and profession", fields: [
    { k: "memberType", label: "Registered as", kind: "select", options: Object.keys(MEMBER_TYPE_LABELS), optionLabels: MEMBER_TYPE_LABELS, required: true, half: true },
    { k: "profession", label: "Primary profession", kind: "select", options: PROFESSIONS, half: true },
  ] },
];

export const BUSINESS_FIELDS: EditField[] = [
  { k: "name", label: "Business name", kind: "text", required: true, max: 120, half: true },
  { k: "brand", label: "Brand / trading name", kind: "text", max: 120, half: true },
  { k: "established", label: "Year established", kind: "text", max: 4, half: true },
  { k: "teamSize", label: "Team size", kind: "text", max: 40, half: true },
  { k: "website", label: "Website", kind: "text", max: 200, half: true },
  { k: "email", label: "Business email", kind: "email", max: 120, half: true },
  { k: "phone", label: "Business phone", kind: "tel", half: true },
  { k: "contact", label: "Contact person", kind: "text", max: 120, half: true },
  { k: "shortDesc", label: "Short description", kind: "textarea", max: 160 },
  { k: "fullDesc", label: "Full description", kind: "textarea", max: 1500 },
];

export type MemberSnapshot = {
  name: string; mobile: string; email: string; dob: string; memberType: string; profession: string; communityId: number | null;
  reg: Record<string, unknown>; profiles: Record<string, Record<string, unknown>>; roles: string[];
  businesses: { id: string; name: string; data: Record<string, unknown> }[];
};

const s = (v: unknown) => (v == null ? "" : String(v));
/** Current values shown in the form. */
export function formValues(m: MemberSnapshot): Record<string, string> {
  const r = m.reg;
  return {
    fullName: m.name, relationName: s(r.relationName), dob: m.dob || s(r.dob), gender: s(r.gender),
    mobile: m.mobile, altMobile: s(r.altMobile), email: m.email,
    address1: s(r.address1), address2: s(r.address2), city: s(r.city), district: s(r.district), state: s(r.state || r.addrState), pincode: s(r.pincode),
    memberType: m.memberType || "INDIVIDUAL", profession: m.profession,
    commState: s(r.commState || r.state || r.addrState), communityId: m.communityId ? String(m.communityId) : s(r.communityId) === "other" ? "other" : "",
    communityName: s(r.communityName), communityOther: s(r.communityOther),
  };
}

/** Editable role-profile fields (visibility pickers are the member's own choice and stay out). */
export function profileFields(role: string): PField[] {
  const schema = PROFILE_SCHEMAS[role as RoleKey];
  if (!schema) return [];
  const out: PField[] = [];
  const walk = (fs: PField[]) => fs.forEach((f) => {
    if (f.type === "visibility") return;
    out.push(f);
    if (f.type === "radio" && f.reveals) walk(f.reveals.fields);
  });
  schema.steps.forEach((st) => walk(st.fields));
  return out;
}

const MOBILE = /^[6-9]\d{9}$/, EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, PIN = /^\d{6}$/, YEAR = /^\d{4}$/;
const clean = (v: unknown, max = 200) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const cleanBlock = (v: unknown, max: number) => String(v ?? "").replace(/\r/g, "").trim().slice(0, max);

export type Errors = Record<string, string>;
export type Change = { key: string; label: string; sensitive?: boolean };

/** Validate submitted core fields. Community existence and mobile uniqueness are checked by the server action. */
export function validateCore(v: Record<string, string>): Errors {
  const e: Errors = {};
  const name = clean(v.fullName, 150);
  if (name.length < 2 || !/[a-z]/i.test(name)) e.fullName = "Enter the member's full name, using letters.";
  if (!MOBILE.test(v.mobile || "")) e.mobile = "Mobile number must be 10 digits starting with 6–9.";
  if (v.altMobile && !MOBILE.test(v.altMobile)) e.altMobile = "Alternate mobile must be 10 digits, or leave it empty.";
  if (v.altMobile && v.altMobile === v.mobile) e.altMobile = "Alternate mobile must differ from the sign-in number.";
  if (!EMAIL.test(v.email || "")) e.email = "Enter an email address like name@example.com.";
  if (v.dob) {
    const d = new Date(`${v.dob}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v.dob) || Number.isNaN(d.getTime())) e.dob = "Enter a valid date.";
    else if (d.getTime() > Date.now()) e.dob = "Date of birth cannot be in the future.";
    else if (d.getUTCFullYear() < 1900) e.dob = "Check the year.";
  }
  if (v.gender && !GENDERS.includes(v.gender)) e.gender = "Choose from the list.";
  if (v.pincode && !PIN.test(v.pincode)) e.pincode = "PIN code is 6 digits.";
  if (v.state && !INDIAN_STATES.includes(v.state)) e.state = "Choose a state from the list.";
  if (!(v.memberType in MEMBER_TYPE_LABELS)) e.memberType = "Choose how the member is registered.";
  if (v.profession && !PROFESSIONS.includes(v.profession)) e.profession = "Choose a profession from the list.";
  if (v.communityId === "other" && clean(v.communityOther).length < 2) e.communityId = "Type the community as declared.";
  return e;
}

export function validateBusiness(id: string, v: Record<string, string>): Errors {
  const e: Errors = {}, p = (k: string) => `b:${id}:${k}`;
  if (clean(v.name, 120).length < 2) e[p("name")] = "Enter the business name.";
  if (v.established && (!YEAR.test(v.established) || +v.established < 1800 || +v.established > new Date().getFullYear())) e[p("established")] = "Enter a year like 2015.";
  if (v.email && !EMAIL.test(v.email)) e[p("email")] = "Enter a valid email, or leave it empty.";
  if (v.phone && !/^[0-9+\-\s]{8,15}$/.test(v.phone)) e[p("phone")] = "Enter a valid phone number, or leave it empty.";
  if (v.website && !/^(https?:\/\/)?[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(v.website)) e[p("website")] = "Enter a website like www.example.com.";
  return e;
}

/** Normalise one profile answer from the form. Chips arrive as several values; lists as one item per line. */
export function profileValue(f: PField, raw: string[]): unknown {
  switch (f.type) {
    case "chips": return [...new Set(raw.map((x) => clean(x, 80)).filter(Boolean))].slice(0, 30);
    case "list": return raw.join("\n").split("\n").map((x) => clean(x, 120)).filter(Boolean).slice(0, f.max);
    case "toggle": return raw[0] === "on";
    case "textarea": return cleanBlock(raw[0], f.max);
    case "select": case "radio": return f.options.includes(raw[0] ?? "") ? raw[0] : "";
    default: return clean(raw[0], 200);
  }
}

/** Empty string, empty list, unticked box and "never answered" all count as empty, so untouched fields are not reported as changed. */
const blank = (v: unknown) => v == null || v === "" || v === false || (Array.isArray(v) && v.length === 0);
const same = (a: unknown, b: unknown) => (blank(a) && blank(b)) || JSON.stringify(a ?? "") === JSON.stringify(b ?? "");
/** Labels of what changed, for the audit entry and the member's notice. Sensitive values are never put in either. */
export function diffCore(before: Record<string, string>, after: Record<string, string>): Change[] {
  const out: Change[] = [];
  for (const sec of CORE_SECTIONS) for (const f of sec.fields) if (!same(before[f.k], after[f.k])) out.push({ key: f.k, label: f.label, sensitive: f.sensitive });
  if (!same(before.communityId, after.communityId) || !same(before.communityOther, after.communityOther) || !same(before.commState, after.commState)) out.push({ key: "community", label: "Community", sensitive: true });
  return out;
}
export { same as sameValue };
