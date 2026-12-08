"use server";
// Business builder mutations (G0–G6). Every action re-checks ownership; numbers are validated and encrypted here.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { audit, requireMember } from "@/lib/auth";
import { encryptField, decryptField, ownBusiness } from "@/lib/business-server";
import { randomBytes } from "node:crypto";
import { INDIAN_STATES } from "@/lib/regform";
import {
  CATEGORY_IDS, CONSTITUTIONS, KINDS, MAX_CATEGORIES, MAX_LOCATIONS, TEAM_SIZES, YEARS,
  cleanHours, cleanLocation, cleanServiceArea, nextSection, normaliseReg, regDef, safeWebsite,
  type BizData, type RegVis, type SectionKey,
} from "@/lib/business";
import type { Vis } from "@/design/ui";
import { udyamVerificationService } from "@/lib/verification-services/udyamVerificationService";
import { gstVerificationService } from "@/lib/verification-services/gstVerificationService";
import { cinVerificationService } from "@/lib/verification-services/cinVerificationService";
import type { Field } from "@/lib/verification-services/core";

export type FormState = { errors?: Record<string, string>; values?: Record<string, string>; ok?: boolean } | null;
/** Echo text inputs back on a validation error so React's post-action form reset keeps what the member typed. */
const echo = (fd: FormData) => Object.fromEntries([...fd.entries()].filter(([k, v]) => typeof v === "string" && !k.startsWith("$") && !k.endsWith("Doc")).map(([k, v]) => [k, String(v).slice(0, 2000)]));
const MAX_BUSINESSES = 10;
const VIS_OK: Vis[] = ["public", "members", "request", "private"];
const clean = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const vis = (v: unknown, d: Vis): Vis => (VIS_OK.includes(v as Vis) ? (v as Vis) : d);

async function load(id: string) {
  const me = await requireMember();
  const b = await ownBusiness(me.id, id);
  if (!b) redirect("/businesses");
  return { me, b };
}
async function save(id: string, me: { id: string }, d: BizData, extra: { name?: string } = {}, action = "business.update") {
  await db.business.update({ where: { id }, data: { data: JSON.stringify(d), ...extra } });
  await audit(me.id, action, `business ${id}`);
  revalidatePath("/businesses", "layout");
}
function after(id: string, section: SectionKey, setup: boolean) {
  const n = setup ? nextSection(section) : null;
  redirect(n ? `/businesses/${id}/${n}?setup=1` : setup ? "/presence?from=onboarding" : "/businesses");
}

export type LookupSource = "udyam" | "gst" | "cin";
const LOOKUP = { udyam: udyamVerificationService, gst: gstVerificationService, cin: cinVerificationService } as const;
const REG_KEY: Record<LookupSource, string> = { udyam: "udyam", gst: "gstin", cin: "cin" };
export type LookupView = { status: string; verified: boolean; number: string; name: string; fields: Field[]; message: string; id: string | null };

/** G1 — fill from a registration: Udyam, GSTIN or CIN looked up with the issuing register through IDSPay (server only). */
export async function lookupBusiness(source: LookupSource, number: string): Promise<LookupView> {
  const me = await requireMember();
  const svc = LOOKUP[source];
  if (!svc) return { status: "invalid_input", verified: false, number: "", name: "", fields: [], message: "Choose Udyam, GSTIN or CIN.", id: null };
  const r = await svc.verify(String(number ?? "").slice(0, 40), { id: me.id, role: me.role });
  return { status: r.status, verified: r.verified, number: r.number, name: r.name, fields: r.fields, message: r.message, id: r.verified ? r.historyId : null };
}

/** Constitution from the register's wording (Udyam organisation type, GST constitution, CIN class/category). */
function constitutionFrom(fields: Field[]): string | undefined {
  const get = (k: string) => fields.find(([l]) => l === k)?.[1] ?? "";
  const t = `${get("Organisation type")} ${get("Constitution of business")}`.toLowerCase();
  const cin = `${get("Company category")} ${get("Company class")}`.toLowerCase();
  if (/propriet/.test(t)) return "Proprietorship";
  if (/limited liability|\bllp\b/.test(t)) return "LLP";
  if (/partner/.test(t)) return "Partnership";
  if (/one person/.test(t)) return "One Person Company (OPC)";
  if (/producer/.test(t)) return "Producer company";
  if (/co-?operative/.test(t)) return "Cooperative";
  if (/self help|\bshg\b/.test(t)) return "Self-help group (SHG)";
  if (/trust|society/.test(t)) return "Society / Trust";
  if (/private limited|pvt/.test(t) || (/limited by shares/.test(cin) && /private/.test(cin))) return "Private limited company";
  if (/public limited/.test(t) || (/limited by shares/.test(cin) && /public/.test(cin))) return "Public limited company";
  return undefined;
}

/** G1 — name + kind. First business becomes primary. A verified lookup (by its history id, re-read on the server)
 *  also saves the registration number (encrypted, private) and the constitution and year the register returned. */
export async function createBusiness(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireMember();
  const name = clean(fd.get("name"), 120);
  const kind = String(fd.get("kind") ?? "");
  const errors: Record<string, string> = {};
  if (name.length < 2) errors.name = "Enter the business name, as registered or as customers know it.";
  if (!KINDS.some((k) => k.value === kind)) errors.kind = "Choose what kind of business it is.";
  if (Object.keys(errors).length) return { errors, values: echo(fd) };
  const count = await db.business.count({ where: { memberId: me.id, archivedAt: null } });
  if (count >= MAX_BUSINESSES) return { errors: { name: `You can add up to ${MAX_BUSINESSES} businesses. Archive one first.` }, values: echo(fd) };
  const d: BizData = { kind: kind as BizData["kind"] };
  const lookupId = String(fd.get("lookupId") ?? "");
  if (lookupId) {
    const h = await db.verificationHistory.findFirst({ where: { id: lookupId, memberId: me.id, status: "verified", type: { in: ["udyam", "gst", "cin"] }, createdAt: { gt: new Date(Date.now() - 86400_000) } } });
    if (h) {
      const source = h.type as LookupSource, key = REG_KEY[source], def = regDef(key);
      const fields = JSON.parse(h.fields || "[]") as Field[];
      if (def && def.re.test(h.number)) d.regs = { [key]: { ct: encryptField(h.number), masked: def.mask(h.number), vis: def.fixedVis ?? "private", at: new Date().toISOString(), fetched: { source, at: h.createdAt.toISOString(), ref: h.providerRef } } };
      const c = constitutionFrom(fields); if (c) d.constitution = c;
      const year = fields.find(([l]) => l === "Registration date")?.[1].match(/(19|20)\d{2}/)?.[0];
      if (year && YEARS.includes(year)) d.established = year;
    }
  }
  const b = await db.business.create({ data: { memberId: me.id, name, primary: count === 0, data: JSON.stringify(d) } });
  await audit(me.id, lookupId ? "business.create_from_register" : "business.create", `business ${b.id}`);
  revalidatePath("/businesses", "layout");
  redirect(`/businesses/${b.id}/identity?setup=1`);
}

/** G2 — identity, contact fields with per-field visibility. */
export async function saveIdentity(id: string, setup: boolean, _: FormState, fd: FormData): Promise<FormState> {
  const { me, b } = await load(id);
  const name = clean(fd.get("name"), 120);
  const website = safeWebsite(String(fd.get("website") ?? ""));
  const email = clean(fd.get("email"), 120).toLowerCase();
  const phone = clean(fd.get("phone"), 20);
  const errors: Record<string, string> = {};
  if (name.length < 2) errors.name = "Enter the business name.";
  if (website === null) errors.website = "Enter a website address like example.in.";
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errors.email = "Enter an email address like name@example.in.";
  if (phone && !/^\+?[\d\s-]{8,16}$/.test(phone)) errors.phone = "Enter a phone number with area code.";
  const established = String(fd.get("established") ?? ""), teamSize = String(fd.get("teamSize") ?? "");
  if (Object.keys(errors).length) return { errors, values: echo(fd) };
  const own = async (doc: FormDataEntryValue | null, kind: string) => {
    const docId = String(doc ?? "");
    if (!docId) return undefined;
    const d = await db.document.findFirst({ where: { id: docId, memberId: me.id, kind } });
    return d ? d.id : undefined;
  };
  const d: BizData = {
    ...b.d, brand: clean(fd.get("brand"), 120), website: website ?? "", websiteVis: vis(fd.get("websiteVis"), "public"),
    email, emailVis: vis(fd.get("emailVis"), "request"), phone, phoneVis: vis(fd.get("phoneVis"), "request"),
    contact: clean(fd.get("contact"), 120), contactVis: vis(fd.get("contactVis"), "members"),
    established: YEARS.includes(established) ? established : "", teamSize: TEAM_SIZES.includes(teamSize) ? teamSize : "",
    logoDoc: (await own(fd.get("logoDoc"), "business_logo")) ?? b.d.logoDoc, coverDoc: (await own(fd.get("coverDoc"), "business_cover")) ?? b.d.coverDoc,
  };
  await save(id, me, d, { name });
  after(id, "identity", setup);
  return null;
}

/** G3 — up to 3 categories from the master list. */
export async function saveCategories(id: string, setup: boolean, categories: string[]) {
  const { me, b } = await load(id);
  const picked = [...new Set((Array.isArray(categories) ? categories : []).filter((c) => CATEGORY_IDS.includes(c)))].slice(0, MAX_CATEGORIES);
  await save(id, me, { ...b.d, categories: picked });
  after(id, "category", setup);
}
export async function suggestCategory(id: string, text: string) {
  const { me, b } = await load(id);
  const s = clean(text, 80);
  if (s.length < 3) return { error: "Describe the category in a few words." };
  await save(id, me, { ...b.d, suggested: s }, {}, "business.category_suggested");
  return { ok: true as const };
}

/** G4 — constitution. */
export async function saveConstitution(id: string, setup: boolean, _: FormState, fd: FormData): Promise<FormState> {
  const { me, b } = await load(id);
  const c = String(fd.get("constitution") ?? "");
  if (!CONSTITUTIONS.includes(c)) return { errors: { constitution: "Choose how the business is set up." } };
  await save(id, me, { ...b.d, constitution: c });
  after(id, "constitution", setup);
  return null;
}

/** G5 — add/replace a number (format check only, stored encrypted, returned masked). */
export async function saveRegistration(id: string, key: string, number: string, v: RegVis) {
  const { me, b } = await load(id);
  const def = regDef(key);
  if (!def) return { error: "Unknown registration." };
  const n = normaliseReg(number);
  if (!def.re.test(n)) return { error: `That doesn't look like a valid ${def.label}. Example: ${def.example}.` };
  const visOut: RegVis = def.fixedVis ?? (["public", "members", "private"].includes(v) ? v : "private");
  // A BECCI verification belongs to the number: it survives re-saving the same number and is dropped when it changes.
  const old = b.d.regs?.[key];
  const same = !!old?.verified && (() => { try { return decryptField(old.ct) === n; } catch { return false; } })();
  const regs = { ...(b.d.regs ?? {}), [key]: { ct: encryptField(n), masked: def.mask(n), vis: visOut, at: new Date().toISOString(), ...(same ? { verified: old!.verified } : {}) } };
  await save(id, me, { ...b.d, regs }, {}, `business.registration_${key}`);
  return { ok: true as const, masked: def.mask(n), vis: visOut };
}
export async function setRegistrationVis(id: string, key: string, v: RegVis) {
  const { me, b } = await load(id);
  const def = regDef(key), r = b.d.regs?.[key];
  if (!def || !r || def.fixedVis) return { error: "Not allowed." };
  if (!["public", "members", "private"].includes(v)) return { error: "Not allowed." };
  await save(id, me, { ...b.d, regs: { ...b.d.regs, [key]: { ...r, vis: v } } }, {}, `business.registration_vis_${key}`);
  return { ok: true as const };
}
export async function removeRegistration(id: string, key: string) {
  const { me, b } = await load(id);
  const regs = { ...(b.d.regs ?? {}) };
  delete regs[key];
  await save(id, me, { ...b.d, regs }, {}, `business.registration_removed_${key}`);
  return { ok: true as const };
}
export async function finishRegistrations(id: string, setup: boolean) {
  await load(id);
  after(id, "registrations", setup);
}

/** G6 — descriptions. */
export async function saveDescription(id: string, setup: boolean, _: FormState, fd: FormData): Promise<FormState> {
  const { me, b } = await load(id);
  const shortDesc = clean(fd.get("shortDesc"), 160);
  const fullDesc = String(fd.get("fullDesc") ?? "").trim().slice(0, 1500);
  const errors: Record<string, string> = {};
  if (shortDesc.length < 10) errors.shortDesc = "Write a short description of at least 10 characters.";
  if (fullDesc.length < 30) errors.fullDesc = "Write a full description of at least 30 characters.";
  if (Object.keys(errors).length) return { errors, values: echo(fd) };
  await save(id, me, { ...b.d, shortDesc, fullDesc });
  after(id, "description", setup);
  return null;
}

/** G0 sheet — make primary / visibility / archive / restore. */
export async function makePrimary(id: string) {
  const { me, b } = await load(id);
  if (b.archivedAt) return { error: "Restore the business first." };
  await db.$transaction([
    db.business.updateMany({ where: { memberId: me.id }, data: { primary: false } }),
    db.business.update({ where: { id }, data: { primary: true } }),
  ]);
  await audit(me.id, "business.primary", `business ${id}`);
  revalidatePath("/businesses", "layout");
  return { ok: true as const };
}
export async function setBusinessVisibility(id: string, v: "public" | "members") {
  const { me } = await load(id);
  if (v !== "public" && v !== "members") return { error: "Not allowed." };
  await db.business.update({ where: { id }, data: { visibility: v } });
  await audit(me.id, `business.visibility_${v}`, `business ${id}`);
  revalidatePath("/businesses", "layout");
  return { ok: true as const };
}
export async function archiveBusiness(id: string) {
  const { me, b } = await load(id);
  await db.business.update({ where: { id }, data: { archivedAt: new Date(), primary: false } });
  if (b.primary) {
    const next = await db.business.findFirst({ where: { memberId: me.id, archivedAt: null }, orderBy: { createdAt: "asc" } });
    if (next) await db.business.update({ where: { id: next.id }, data: { primary: true } });
  }
  await audit(me.id, "business.archive", `business ${id}`);
  revalidatePath("/businesses", "layout");
  return { ok: true as const };
}
export async function restoreBusiness(id: string) {
  const { me } = await load(id);
  const hasPrimary = await db.business.count({ where: { memberId: me.id, archivedAt: null, primary: true } });
  await db.business.update({ where: { id }, data: { archivedAt: null, primary: hasPrimary === 0 } });
  await audit(me.id, "business.restore", `business ${id}`);
  revalidatePath("/businesses", "layout");
  return { ok: true as const };
}

/** J1 — operating hours and closures. */
export async function saveHours(id: string, payload: unknown) {
  const { me, b } = await load(id);
  const { hours, errors } = cleanHours(payload);
  if (Object.keys(errors).length) return { errors };
  await save(id, me, { ...b.d, hours }, {}, "business.hours");
  revalidatePath("/dashboard");
  revalidatePath("/profile/completion");
  return { ok: true as const, hours };
}

/** K1 — add or update a business location. Any match with the member's home address is stripped to district/state. */
export async function saveLocation(id: string, payload: unknown) {
  const { me, b } = await load(id);
  const reg = (() => { try { return JSON.parse(me.data || "{}").reg ?? {}; } catch { return {}; } })();
  const { location, errors, becameHome } = cleanLocation(payload, { street: reg.street, area: reg.area, city: reg.city, pin: reg.pin }, INDIAN_STATES);
  if (Object.keys(errors).length) return { errors };
  const list = [...(b.d.locations ?? [])];
  const idx = location.id ? list.findIndex((x) => x.id === location.id) : -1;
  if (idx >= 0) list[idx] = location;
  else {
    if (list.length >= MAX_LOCATIONS) return { errors: { form: `You can add up to ${MAX_LOCATIONS} locations.` } };
    list.push({ ...location, id: randomBytes(6).toString("hex") });
  }
  await save(id, me, { ...b.d, locations: list }, {}, "business.location");
  revalidatePath("/dashboard");
  revalidatePath("/profile/completion");
  return { ok: true as const, locations: list, becameHome };
}
export async function removeLocation(id: string, locId: string) {
  const { me, b } = await load(id);
  const locations = (b.d.locations ?? []).filter((x) => x.id !== locId);
  await save(id, me, { ...b.d, locations }, {}, "business.location_removed");
  revalidatePath("/dashboard");
  revalidatePath("/profile/completion");
  return { ok: true as const, locations };
}

/** K2 — service area. */
export async function saveServiceArea(id: string, payload: unknown) {
  const { me, b } = await load(id);
  const { serviceArea, errors } = cleanServiceArea(payload, INDIAN_STATES);
  if (Object.keys(errors).length) return { errors };
  await save(id, me, { ...b.d, serviceArea }, {}, "business.service_area");
  revalidatePath("/dashboard");
  revalidatePath("/profile/completion");
  return { ok: true as const, serviceArea };
}
