// Digital Passport privacy filter (pure — no DB, no request state; unit-tested in scripts/test-passport-filter.ts).
// Rule: the API filters before returning. Only items whose visibility admits the audience are copied into
// PassportView. Protected fields (DOB, gender, parent's name, community, Aadhaar, address, private contact,
// salary) are never read here, so they cannot leak.
import { registrationId, roleTitle } from "./bdp";
import {
  REGISTRATIONS, categoryItem, closureLines, hasHours, hoursLines, locationLine, parseBiz, serviceAreaText,
  type BizHours, type BizLocation, type BizServiceArea,
} from "./business";
import { hasPrice, itemSub, parseItem, priceText, type ItemData, type ItemKind } from "./catalogue";
import { platform, scopeLabel, type Credential, type Networking, type StoredLink } from "./presence";
import type { PassportConfig, PassportSectionKey, PassportView } from "./passport-types";

export type Audience = "public" | "member";
type ItemVis = "public" | "members" | "request" | "private" | "never";
type Profile = Record<string, unknown>;

/** Member data the filter may read. Assembled by passport.ts from Member + Member.data — nothing else. */
export type PassportSource = {
  name: string;
  passportId: string;
  district: string;
  state: string;
  registeredAt: Date;
  kyc?: boolean; // KYC (Aadhaar via DigiLocker) done: the verified tick; no KYC data is copied
  roles: string[];
  primaryRole: string;
  profiles: Record<string, Profile>;
  aspirations: string[];
  business?: BusinessSource | null;
  links?: StoredLink[]; // N1 digital presence (personal + business-owned)
  photoUrl?: string | null; // profile photo: members only unless privacy.photo is "public"
  credentials?: Credential[]; // M1, self-declared
  privacy?: { headline?: ItemVis; education?: ItemVis; skills?: ItemVis; photo?: ItemVis }; // P1 section-level choices
  networking?: Networking | null; // O1–O4; null = never configured (fall back to profile-derived lists)
};
/** Primary business (Business builder). Only masked registration values; contact fields are never copied. */
export type BusinessSource = {
  id: string | null; name: string; visibility: "public" | "members"; categories: string[]; constitution: string | null; established: string | null;
  shortDesc: string | null; fullDesc: string | null; website: string | null; websiteVis: ItemVis; regs: { label: string; masked: string; vis: ItemVis; verified: boolean }[];
  hours: BizHours | null; locations: BizLocation[]; serviceArea: BizServiceArea | null;
  items: CatalogueSource[];
};
/** Catalogue item as the filter sees it (already in display order). */
export type CatalogueSource = { kind: ItemKind; name: string; sub: string; vis: ItemVis; featured: boolean; d: ItemData };
export type CatalogueRow = { kind: string; name: string; groupName: string; visibility: string; featured: boolean; data: string };
export type BusinessRow = { id?: string; name: string; visibility: string; data: string };
export function businessSourceOf(b: BusinessRow | null | undefined, items: CatalogueRow[] = []): BusinessSource | null {
  if (!b) return null;
  const d = parseBiz(b.data);
  const locations = (Array.isArray(d.locations) ? d.locations : []).map((l) =>
    l.kind === "home" ? { ...l, name: "", line1: "", area: "", city: "", pin: "" } : l,
  );
  return {
    id: b.id ?? null, name: b.name, visibility: b.visibility === "members" ? "members" : "public", categories: (d.categories ?? []).map(categoryItem),
    constitution: d.constitution || null, established: d.established || null, shortDesc: d.shortDesc || null, fullDesc: d.fullDesc || null,
    website: d.website || null, websiteVis: (d.websiteVis as ItemVis) ?? "public",
    regs: REGISTRATIONS.filter((r) => d.regs?.[r.key]).map((r) => ({ label: r.label, masked: d.regs![r.key].masked, vis: r.fixedVis ?? d.regs![r.key].vis, verified: !!d.regs![r.key].verified })),
    hours: hasHours(d.hours) ? d.hours! : null, locations, serviceArea: d.serviceArea ?? null,
    items: items.map((it) => { const id = parseItem(it.data); return { kind: it.kind as ItemKind, name: it.name, sub: itemSub(it.kind as ItemKind, it.groupName, id), vis: (["public", "members"].includes(it.visibility) ? it.visibility : "private") as ItemVis, featured: it.featured, d: id }; }),
  };
}
export type MemberSourceRow = { name: string; tempNo: number | null; submittedAt: Date | null; createdAt: Date; data: string };
/** Raw Member row → the only fields the Passport may use. DOB, gender, parent, community, documents, address lines and contact are not copied. */
export function sourceOf(m: MemberSourceRow, business?: BusinessRow | null, items: CatalogueRow[] = []): PassportSource {
  const data = JSON.parse(m.data || "{}");
  const reg = data.reg ?? {}, bdp = data.bdp ?? {};
  return {
    name: m.name, passportId: registrationId(m.tempNo, reg.state ?? "", m.submittedAt ?? m.createdAt),
    district: typeof reg.district === "string" ? reg.district : "", state: typeof reg.state === "string" ? reg.state : "",
    registeredAt: m.submittedAt ?? m.createdAt, kyc: !!(reg.kyc?.verified || data.kyc?.verified), roles: Array.isArray(bdp.roles) ? bdp.roles : [], primaryRole: bdp.primaryRole ?? "",
    profiles: bdp.profiles ?? {}, aspirations: Array.isArray(bdp.aspirations) ? bdp.aspirations : [], business: businessSourceOf(business, items),
    links: Array.isArray(bdp.presence) ? bdp.presence : [], credentials: Array.isArray(bdp.credentials) ? bdp.credentials : [], privacy: bdp.privacy && typeof bdp.privacy === "object" ? bdp.privacy : {}, networking: bdp.networking && typeof bdp.networking === "object" ? bdp.networking : null,
  };
}
export type StoredConfig = { leadWith?: string; order?: PassportSectionKey[]; off?: PassportSectionKey[] };

export const SECTION_LABELS: Record<PassportSectionKey, string> = {
  about: "About", enterprise: "Enterprise", catalogue: "Catalogue", services: "Services and products", hours: "Hours and service area",
  locations: "Locations", networking: "Networking", credentials: "Credentials", presence: "Digital presence", education: "Education", membersOnly: "For BECCI members",
};
export const SECTION_KEYS = Object.keys(SECTION_LABELS) as PassportSectionKey[];
/** Where a member adds content for each section (existing editors only). */
export const SECTION_ADD: Record<PassportSectionKey, { href: string; cta: string }> = {
  about: { href: "/onboarding/profession", cta: "Add about you" }, enterprise: { href: "/businesses", cta: "Add your business" },
  catalogue: { href: "/businesses", cta: "Add products" }, services: { href: "/onboarding/profession", cta: "Add services" },
  hours: { href: "/businesses", cta: "Add hours" }, locations: { href: "/businesses", cta: "Add locations" },
  networking: { href: "/networking", cta: "Add what you offer" }, credentials: { href: "/profile/credentials", cta: "Add credentials" },
  presence: { href: "/presence", cta: "Add links" }, education: { href: "/onboarding/profession", cta: "Add education" },
  membersOnly: { href: "/settings/privacy", cta: "Choose member-only details" },
};
// Sections fed by modules that are not built yet (Business builder, catalogue, credentials, presence).
const LATER: Partial<Record<PassportSectionKey, string>> = {
  enterprise: "Add a business in My businesses", catalogue: "Add products in your business catalogue",
  hours: "Add operating hours in your business", locations: "Add locations in your business",
  credentials: "Add them in My profile → Credentials", presence: "Add links in Digital presence",
};

/** The stricter of two visibilities (business-level visibility caps each item). */
const minVis = (a: ItemVis, b: ItemVis): ItemVis => (a === "public" ? b : a);
const allows = (vis: ItemVis, a: Audience) => vis === "public" || (vis === "members" && a === "member");
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const list = (v: unknown) => (Array.isArray(v) ? v.map((x) => str(x)).filter(Boolean) : []);
const vis = (p: Profile | undefined, k: string, d: ItemVis): ItemVis => {
  const v = str(p?.[k]);
  return (["public", "members", "request", "private", "never"].includes(v) ? v : d) as ItemVis;
};
const uniq = (xs: string[]) => [...new Set(xs)];

export function leadRole(src: PassportSource, cfg: StoredConfig) {
  return cfg.leadWith && src.roles.includes(cfg.leadWith) ? cfg.leadWith : src.primaryRole || src.roles[0] || "";
}

export function headline(src: PassportSource, role: string, audience: Audience = "public"): string {
  const p = src.profiles[role] ?? {};
  switch (role) {
    case "business": {
      const b = src.business;
      return b && allows(b.visibility, audience) ? `Owner, ${b.name}` : "Business owner";
    }
    case "professional":
    case "artisan": {
      const occ = str(p.occupation), spec = str(p.specialisation);
      return [occ || roleTitle(role), spec].filter(Boolean).join(" · ");
    }
    case "student": {
      const c = str(p.course), i = str(p.institution);
      return c ? `${c} student${i ? `, ${i}` : ""}` : "Student";
    }
    case "salaried": {
      const d = str(p.designation) || "Salaried professional", e = str(p.employer);
      return e && vis(p, "employerVis", "members") === "public" ? `${d}, ${e}` : d;
    }
    case "retired": return str(p.previous) ? `Retired ${str(p.previous)}` : "Retired";
    case "other": return str(p.occupation) || "BECCI member";
    default: return role ? roleTitle(role) : "BECCI member";
  }
}

/** Every candidate section, before audience filtering, with item-level visibility. */
function candidates(src: PassportSource) {
  const P = src.profiles;
  const services: { name: string; detail: string | null; vis: ItemVis; priceVis?: ItemVis; d?: ItemData }[] = [];
  for (const it of src.business?.items ?? []) if (it.kind === "service") services.push({ name: it.name, detail: null, vis: it.vis === "private" ? "private" : minVis(it.vis, src.business!.visibility), priceVis: it.d.priceVis ?? "public", d: it.d });
  for (const r of ["professional", "artisan"] as const) for (const s of list(P[r]?.services)) services.push({ name: s, detail: null, vis: "public" });
  if (str(P.homemaker?.offer)) services.push({ name: str(P.homemaker.offer), detail: str(P.homemaker.duration) || null, vis: "public" });

  const offer = uniq([...Object.values(P).flatMap((p) => list(p.skills)), ...list(P.retired?.contribute)]);
  const seek = uniq([...src.aspirations, ...list(P.student?.looking)]);
  const availability = str(P.retired?.availability) || null;

  const about: { title: string; body: string; vis: ItemVis }[] = [];
  const text = (role: string, k: string, title: string) => { const b = str(P[role]?.[k]); if (b) about.push({ title, body: b, vis: vis(P[role], `${k}Vis`, "private") }); };
  const b = src.business;
  if (b?.fullDesc) about.push({ title: b.shortDesc ?? `About ${b.name}`, body: b.fullDesc, vis: b.visibility });
  text("student", "idea", "My business idea"); text("professional", "plan", "What's next"); text("artisan", "plan", "What's next"); text("other", "interests", "About me");

  const st = P.student;
  const education = st && str(st.institution) ? { institution: str(st.institution), course: [str(st.course), str(st.specialisation)].filter(Boolean).join(" · ") || null, completion: str(st.completion) ? `Expected ${str(st.completion)}` : null } : null;

  const mo: { label: string; value: string; vis: ItemVis }[] = [];
  const exp = str(P.professional?.experience) || str(P.artisan?.experience) || str(P.salaried?.experience) || str(P.retired?.years);
  if (exp) mo.push({ label: "Experience", value: exp, vis: "members" });
  if (str(P.salaried?.employer)) { const v = vis(P.salaried, "employerVis", "members"); if (v === "members") mo.push({ label: "Employer", value: str(P.salaried.employer), vis: "members" }); }
  const brand = str(P.professional?.brandName) || str(P.artisan?.brandName);
  if (brand) mo.push({ label: "Works as", value: brand, vis: "members" });
  return { services, offer, seek, availability, about, education, mo, b };
}

/** Price only when its own visibility admits the audience; never a number that was hidden. */
function priceFor(d: ItemData, pv: ItemVis, audience: Audience): { price: string | null; priceNote: string | null } {
  if (d.price?.mode === "hidden") return { price: null, priceNote: null };
  if (!hasPrice(d.price)) return { price: null, priceNote: "Price on request" };
  if (!allows(pv, audience)) return { price: null, priceNote: pv === "members" ? "Price shown to BECCI members" : "Price on request" };
  return { price: priceText(d.price), priceNote: d.minOrder ? `Min. order ${d.minOrder}` : null };
}

export type Built = { view: Omit<PassportView, "status" | "slug" | "url" | "qrSvg">; counts: Record<PassportSectionKey, number>; privateCount: number };

export function buildView(src: PassportSource, cfg: StoredConfig, audience: Audience): Built {
  const c = candidates(src);
  const lead = leadRole(src, cfg);
  const counts = Object.fromEntries(SECTION_KEYS.map((k) => [k, 0])) as Record<PassportSectionKey, number>;
  const off = new Set(cfg.off ?? []);
  const view: Built["view"] = {
    audience, passportId: src.passportId, enquiryHref: null, sections: [],
    person: {
      name: src.name, headline: allows(src.privacy?.headline ?? "public", audience) ? headline(src, lead, audience) : "BECCI member",
      place: [src.district, src.state].filter(Boolean).join(", ") || null,
      avatarUrl: allows(src.privacy?.photo === "public" ? "public" : "members", audience) ? src.photoUrl ?? null : null, roles: allows(src.privacy?.headline ?? "public", audience) ? uniq([lead, ...src.roles]).filter(Boolean).map(roleTitle) : [],
      registeredSince: src.registeredAt.toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "Asia/Kolkata" }),
      verified: !!src.kyc,
    },
  };
  const ab = c.about.filter((x) => allows(x.vis, audience));
  counts.about = c.about.filter((x) => allows(x.vis, "member")).length;
  if (ab.length) view.about = { title: ab[0].title, body: ab.map((x) => x.body).join("\n\n") };

  const sv = c.services.filter((x) => allows(x.vis, audience));
  counts.services = c.services.filter((x) => allows(x.vis, "member")).length;
  if (sv.length) view.services = { items: sv.map((x) => ({ name: x.name, detail: x.d ? [x.d.shortDesc, priceFor(x.d, x.priceVis ?? "public", audience).price, x.d.serviceArea].filter(Boolean).join(" · ") || null : x.detail })) };

  const bz = src.business;
  const prods = (bz?.items ?? []).filter((it) => it.kind === "product").map((it) => ({ ...it, vis: it.vis === "private" ? ("private" as ItemVis) : minVis(it.vis, bz!.visibility) }));
  counts.catalogue = prods.filter((x) => allows(x.vis, "member")).length;
  const pub = prods.filter((x) => allows(x.vis, audience)).sort((a, b) => Number(b.featured) - Number(a.featured));
  if (pub.length) view.catalogue = {
    items: pub.slice(0, 6).map((x) => ({ name: x.name, variant: x.sub || null, ...priceFor(x.d, x.d.priceVis ?? "public", audience), imageUrl: null, enquireHref: null })),
    totalPublic: pub.length, viewAllHref: null,
  };

  const n = src.networking;
  if (n) {
    // O1–O4: member-chosen lists, each with its own visibility and on/off switch.
    const pick = (list: string[] | undefined, on: boolean | undefined, v: ItemVis, a: Audience) => (on !== false && allows(v, a) ? list ?? [] : []);
    const avail = (a: Audience) => (allows(n.availabilityVis ?? "public", a) ? [...(n.availability ?? []), scopeLabel(n.scope, src.district, src.state)].filter(Boolean).join(" · ") || c.availability : c.availability);
    const net = (a: Audience) => ({ offer: pick(n.offer, n.offerOn, n.offerVis ?? "public", a), seek: pick(n.seek, n.seekOn, n.seekVis ?? "members", a), availability: avail(a) });
    const mine = net("member"), theirs = net(audience);
    counts.networking = mine.offer.length + mine.seek.length + (mine.availability ? 1 : 0);
    if (theirs.offer.length || theirs.seek.length || theirs.availability) view.networking = theirs;
  } else {
    // Profile-derived lists; P1 "Skills and aspirations" caps both (default: skills public, aspirations members).
    const sv = src.privacy?.skills ?? "public";
    const offer = allows(sv, audience) ? c.offer : [];
    const seek = audience === "member" && allows(sv, "member") ? c.seek : [];
    counts.networking = (allows(sv, "member") ? c.offer.length + c.seek.length : 0) + (c.availability ? 1 : 0);
    if (offer.length || seek.length || c.availability) view.networking = { offer, seek, availability: c.availability };
  }

  const b = c.b;
  const serves = b?.serviceArea && allows(minVis(b.serviceArea.vis, b.visibility), audience) ? serviceAreaText(b.serviceArea) : null;
  counts.enterprise = b ? 1 + b.regs.filter((r) => allows(r.vis, "member")).length : 0;
  if (b && allows(b.visibility, audience)) {
    view.enterprise = {
      name: b.name, category: b.categories.join(", ") || null, constitution: b.constitution?.replace(/ \(.*\)$/, "") ?? null,
      established: b.established, serves,
      // "Verified" only when a BECCI officer approved this exact number (Verification centre); otherwise self-declared.
      registrations: b.regs.filter((r) => allows(r.vis, audience)).map((r) => ({ label: r.label, maskedValue: r.masked, badge: r.verified ? { kind: "verified" as const, label: `${r.label} verified` } : { kind: "self-declared" as const, label: "Self-declared" } })),
    };
  }
  const hrVis = b?.hours ? minVis(b.hours.vis, b.visibility) : "private";
  const saVis = b?.serviceArea ? minVis(b.serviceArea.vis, b.visibility) : "private";
  counts.hours = (b?.hours && allows(hrVis, "member") ? 1 : 0) + (b?.serviceArea && allows(saVis, "member") ? 1 : 0);
  const hrLines = b?.hours && allows(hrVis, audience) ? [...hoursLines(b.hours), ...closureLines(b.hours.closures)] : [];
  if (hrLines.length || serves) view.hours = { lines: hrLines, serviceArea: serves };

  const locs = b ? b.locations.filter((l) => allows(minVis(l.vis, b.visibility), audience)).map(locationLine) : [];
  counts.locations = b ? b.locations.filter((l) => allows(minVis(l.vis, b.visibility), "member")).length : 0;
  if (locs.length) view.locations = { lines: locs };


  // N1: business website (G2) + links owned by the member or the primary business. "Contact on request" and private never appear.
  const presence = (a: Audience) => [
    ...(b?.website && allows(b.visibility, a) && allows(b.websiteVis, a) ? [{ label: "Website", display: b.website.replace(/^https?:\/\//, ""), href: b.website }] : []),
    ...(src.links ?? []).filter((l) => (l.belongsTo === "me" || (b?.id && l.belongsTo === b.id && allows(b.visibility, a))) && allows(l.vis as ItemVis, a) && /^https:\/\//.test(l.url))
      .map((l) => ({ label: l.label || platform(l.platform)?.label || "Link", display: l.display, href: l.url })),
  ];
  // M1: credentials are always "self-declared" in P0 — a "verified" badge needs real verification.
  const creds = (a: Audience) => (src.credentials ?? []).filter((x) => x.title && allows(x.vis as ItemVis, a));
  counts.credentials = creds("member").length;
  const cr = creds(audience);
  if (cr.length) view.credentials = { items: cr.map((x) => ({ title: x.title, issuer: x.issuer || null, year: x.year || null, badge: { kind: "self-declared" as const, label: "Self-declared" } })) };
  counts.presence = presence("member").length;
  const pres = presence(audience);
  if (pres.length) view.presence = { links: pres };

  counts.education = c.education && allows(src.privacy?.education ?? "public", "member") ? 1 : 0;
  if (c.education && allows(src.privacy?.education ?? "public", audience)) view.education = c.education;

  counts.membersOnly = c.mo.length;
  if (audience === "member" && c.mo.length) view.membersOnly = { fields: c.mo.map(({ label, value }) => ({ label, value })) };

  const order = sectionOrder(cfg, lead);
  view.sections = order.filter((k) => !off.has(k) && view[k as keyof typeof view] !== undefined);
  for (const k of off) delete (view as Record<string, unknown>)[k];
  const privateCount = c.about.filter((x) => !allows(x.vis, "member")).length;
  return { view, counts, privateCount };
}

export function sectionOrder(cfg: StoredConfig, lead: string): PassportSectionKey[] {
  const base: PassportSectionKey[] = lead === "student"
    ? ["education", "about", "networking", "services", "credentials", "presence", "membersOnly", "enterprise", "catalogue", "hours", "locations"]
    : ["about", "enterprise", "catalogue", "services", "hours", "locations", "networking", "credentials", "presence", "education", "membersOnly"];
  const saved = (cfg.order ?? []).filter((k) => SECTION_KEYS.includes(k));
  return uniq([...saved, ...base]) as PassportSectionKey[];
}

export function configFor(src: PassportSource, cfg: StoredConfig): PassportConfig {
  const lead = leadRole(src, cfg);
  const { counts } = buildView(src, cfg, "member");
  const off = new Set(cfg.off ?? []);
  return {
    leadWith: lead,
    sections: sectionOrder(cfg, lead).map((key) => ({
      key, label: SECTION_LABELS[key], on: !off.has(key) && counts[key] > 0, count: counts[key] || null,
      note: counts[key] ? (key === "membersOnly" ? "Only signed-in BECCI members see this" : null) : LATER[key] ?? "Nothing to show yet — hidden automatically",
    })),
  };
}

/** Validate a config posted by the client: known keys only, leadWith must be one of the member's roles.
 *  Empty sections are not recorded as "off", so they appear automatically once they have content. */
export function sanitizeConfig(input: PassportConfig, src: PassportSource): StoredConfig {
  const { counts } = buildView(src, {}, "member");
  const secs = (Array.isArray(input?.sections) ? input.sections : []).filter((s) => SECTION_KEYS.includes(s?.key));
  return {
    leadWith: src.roles.includes(input?.leadWith) ? input.leadWith : undefined,
    order: uniq(secs.map((s) => s.key)) as PassportSectionKey[],
    off: uniq(secs.filter((s) => s.on === false && counts[s.key] > 0).map((s) => s.key)) as PassportSectionKey[],
  };
}
