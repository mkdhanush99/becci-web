// Unit tests for the Passport privacy filter. Run: npm run test:passport
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildView, configFor, sanitizeConfig, sourceOf, type StoredConfig } from "../src/lib/passport-filter";
import type { PassportConfig } from "../src/lib/passport-types";

const SECRETS = ["1990-04-12", "Female", "Ramaiah", "Mudiraj", "1234 5678 9012", "Flat 4B", "Road No. 12", "500034", "9876543210", "lakshmi@example.com", "Above ₹1,00,000", "secret plan text", "MY-PRIVATE-IDEA"];
const member = (bdp: Record<string, unknown>) => ({
  name: "Lakshmi Murthy", tempNo: 184, submittedAt: new Date("2026-03-10T06:00:00Z"), createdAt: new Date("2026-03-01"),
  data: JSON.stringify({
    reg: { firstName: "Lakshmi", state: "Telangana", district: "Hyderabad", dob: "1990-04-12", gender: "Female", fatherName: "Ramaiah", community: "Mudiraj",
      aadhaar: "1234 5678 9012", street: "Flat 4B", area: "Road No. 12", city: "Banjara Hills", pin: "500034", mobile: "9876543210", email: "lakshmi@example.com", docs: { aadhaar: "doc_1" } },
    bdp,
  }),
});
const pro = {
  roles: ["professional", "salaried", "student"], primaryRole: "professional", aspirations: ["Mentoring", "Networking"],
  profiles: {
    professional: { occupation: "Chartered accountant", specialisation: "GST", experience: "10+ years", services: ["GST returns", "Audit"], skills: ["Compliance"], plan: "secret plan text", brandName: "LM Associates" },
    salaried: { employer: "Acme Ltd", designation: "Manager", salary: "Above ₹1,00,000", employerVis: "members" },
    student: { institution: "Osmania University", course: "MBA", completion: "2027", idea: "MY-PRIVATE-IDEA", ideaVis: "private", looking: ["Mentoring"] },
  },
};
const src = sourceOf(member(pro));
const json = (x: unknown) => JSON.stringify(x);

test("protected fields never reach any audience", () => {
  for (const a of ["public", "member"] as const) {
    const out = json(buildView(src, {}, a));
    for (const s of SECRETS) assert.ok(!out.includes(s), `${a} view leaked ${s}`);
    assert.ok(!out.includes("Banjara Hills"), "city (address line) leaked");
  }
  assert.ok(!json(src).includes("1234 5678 9012") && !json(src).includes("Flat 4B"), "sourceOf copied protected data");
});

test("public view excludes members-only data", () => {
  const { view } = buildView(src, {}, "public");
  assert.equal(view.membersOnly, undefined);
  assert.deepEqual(view.networking?.seek, []);
  assert.ok(!json(view).includes("Acme Ltd"));
  assert.ok(!json(view).includes("10+ years"));
  assert.ok(!view.sections.includes("membersOnly"));
});

test("member view includes members-only data", () => {
  const { view } = buildView(src, {}, "member");
  assert.deepEqual(view.membersOnly?.fields.map((f) => f.label), ["Experience", "Employer", "Works as"]);
  assert.deepEqual(view.networking?.seek, ["Mentoring", "Networking"]);
  assert.ok(view.sections.includes("membersOnly"));
});

test("member-chosen visibility is honoured", () => {
  const pub = sourceOf(member({ ...pro, profiles: { ...pro.profiles, student: { ...pro.profiles.student, ideaVis: "public" }, salaried: { ...pro.profiles.salaried, employerVis: "public" } } }));
  const v = buildView(pub, { leadWith: "salaried" }, "public").view;
  assert.equal(v.about?.body, "MY-PRIVATE-IDEA");
  assert.equal(v.person.headline, "Manager, Acme Ltd");
  const priv = sourceOf(member({ ...pro, profiles: { ...pro.profiles, salaried: { ...pro.profiles.salaried, employerVis: "private" } } }));
  assert.ok(!json(buildView(priv, {}, "member")).includes("Acme Ltd"));
});

test("empty and switched-off sections are omitted", () => {
  const { view } = buildView(src, { off: ["services"] }, "public");
  assert.equal(view.services, undefined);
  assert.ok(!view.sections.includes("services"));
  for (const k of view.sections) assert.notEqual((view as Record<string, unknown>)[k], undefined, `${k} listed but empty`);
  for (const k of ["enterprise", "catalogue", "credentials", "presence", "hours", "locations"]) assert.ok(!view.sections.includes(k as never));
});

test("headline, roles, place and ID", () => {
  const { view } = buildView(src, {}, "public");
  assert.equal(view.person.headline, "Chartered accountant · GST");
  assert.equal(view.person.place, "Hyderabad, Telangana");
  assert.equal(view.passportId, "BDP-TS-2026-000184");
  assert.equal(view.person.roles[0], "Self-employed");
  assert.equal(view.enquiryHref, null);
});

test("lead with student puts education first", () => {
  const { view } = buildView(src, { leadWith: "student" }, "public");
  assert.equal(view.sections[0], "education");
  assert.equal(view.person.headline, "MBA student, Osmania University");
});

test("sanitizeConfig rejects unknown keys and roles, keeps empty sections auto", () => {
  const input = { leadWith: "admin", sections: [{ key: "services", label: "x", on: false, count: 2, note: null }, { key: "aadhaar", label: "x", on: true, count: 1, note: null }, { key: "catalogue", label: "x", on: false, count: null, note: null }] } as unknown as PassportConfig;
  const c: StoredConfig = sanitizeConfig(input, src);
  assert.equal(c.leadWith, undefined);
  assert.deepEqual(c.order, ["services", "catalogue"]);
  assert.deepEqual(c.off, ["services"]);
  assert.equal(sanitizeConfig({ leadWith: "student", sections: [] }, src).leadWith, "student");
});

test("configFor marks empty sections as hidden automatically", () => {
  const cfg = configFor(src, {});
  const cat = cfg.sections.find((s) => s.key === "catalogue")!;
  assert.equal(cat.on, false);
  assert.match(cat.note ?? "", /catalogue/);
  assert.equal(cfg.sections.find((s) => s.key === "services")!.on, true);
});

test("new registrant with no roles still yields a valid minimal view", () => {
  const v = buildView(sourceOf(member({})), {}, "public").view;
  assert.deepEqual(v.sections, []);
  assert.equal(v.person.headline, "BECCI member");
});

// ---- Business builder → Passport ----
const bizRow = (visibility: string, over: Record<string, unknown> = {}) => ({
  name: "Sri Lakshmi Home Foods", visibility,
  data: JSON.stringify({
    kind: "products", brand: "Lakshmi's Kitchen", website: "https://lakshmiskitchen.example.in", websiteVis: "public",
    email: "orders@lakshmiskitchen.example.in", emailVis: "request", phone: "+91 40 5555 2211", phoneVis: "request", contact: "Lakshmi Murthy (Owner)", contactVis: "members",
    categories: ["Food processing › Pickles & condiments"], constitution: "Proprietorship", established: "2019",
    shortDesc: "Homemade Andhra pickles and podis.", fullDesc: "Started in 2019 from our home kitchen.",
    regs: {
      fssai: { ct: "CIPHERTEXT-FSSAI", masked: "1362•••••••408", vis: "public", at: "" },
      udyam: { ct: "CIPHERTEXT-UDYAM", masked: "UDYAM-TS-02-•••••89", vis: "private", at: "" },
      pan: { ct: "CIPHERTEXT-PAN", masked: "•••••1234F", vis: "public", at: "" }, // stored vis ignored: PAN is fixed "never"
      gstin: { ct: "CIPHERTEXT-GST", masked: "36•••••••••Z5", vis: "members", at: "" },
    }, ...over,
  }),
});
const bizMember = member({ roles: ["business"], primaryRole: "business", profiles: {} });

test("public business appears with only public registrations", () => {
  const v = buildView(sourceOf(bizMember, bizRow("public")), {}, "public").view;
  assert.equal(v.person.headline, "Owner, Sri Lakshmi Home Foods");
  assert.equal(v.enterprise?.name, "Sri Lakshmi Home Foods");
  assert.equal(v.enterprise?.category, "Pickles & condiments");
  assert.deepEqual(v.enterprise?.registrations.map((r) => r.label), ["FSSAI licence"]);
  assert.equal(v.enterprise?.registrations[0].badge.kind, "self-declared");
  assert.equal(v.about?.title, "Homemade Andhra pickles and podis.");
  assert.equal(v.presence?.links[0].href, "https://lakshmiskitchen.example.in");
  assert.ok(v.sections.includes("enterprise") && v.sections.includes("presence"));
});

test("member view adds members-only registrations; PAN and private never", () => {
  const out = json(buildView(sourceOf(bizMember, bizRow("public")), {}, "member"));
  assert.ok(out.includes("GSTIN"));
  for (const s of ["1234F", "UDYAM", "CIPHERTEXT", "orders@", "5555", "Lakshmi Murthy (Owner)"]) assert.ok(!out.includes(s), `leaked ${s}`);
});

test("members-only business is hidden from the public, including the headline", () => {
  const pub = buildView(sourceOf(bizMember, bizRow("members")), {}, "public").view;
  assert.equal(pub.enterprise, undefined);
  assert.equal(pub.presence, undefined);
  assert.equal(pub.about, undefined);
  assert.equal(pub.person.headline, "Business owner");
  assert.ok(!json(pub).includes("Sri Lakshmi"));
  assert.equal(buildView(sourceOf(bizMember, bizRow("members")), {}, "member").view.enterprise?.name, "Sri Lakshmi Home Foods");
});

test("website set to private is not shown", () => {
  const v = buildView(sourceOf(bizMember, bizRow("public", { websiteVis: "private" })), {}, "member").view;
  assert.equal(v.presence, undefined);
});

// ---- Catalogue → Passport ----
const item = (kind: string, name: string, visibility: string, data: Record<string, unknown>, featured = false) => ({ kind, name, groupName: "Pickles", visibility, featured, data: JSON.stringify(data) });
const catItems = [
  item("product", "Gongura pickle", "public", { unit: "Jar", price: { mode: "range", from: 180, to: 340 }, priceVis: "public" }),
  item("product", "Avakaya pickle", "public", { price: { mode: "from", amount: 320 }, priceVis: "members" }, true),
  item("product", "Bulk order", "members", { price: { mode: "request" } }),
  item("product", "Secret recipe", "private", { price: { mode: "fixed", amount: 999 } }),
  item("product", "Tomato pickle", "public", { price: { mode: "fixed", amount: 777 }, priceVis: "private" }),
  item("service", "Pickle workshop", "public", { shortDesc: "3-hour session", price: { mode: "per_person", amount: 600 }, priceVis: "public", serviceArea: "Hyderabad (in person)" }),
];

test("catalogue: public sees only public items and public prices", () => {
  const v = buildView(sourceOf(bizMember, bizRow("public"), catItems), {}, "public").view;
  assert.deepEqual(v.catalogue?.items.map((i) => i.name), ["Avakaya pickle", "Gongura pickle", "Tomato pickle"]); // featured first
  assert.equal(v.catalogue?.items[1].price, "₹180 – ₹340");
  assert.equal(v.catalogue?.items[0].price, null);
  assert.equal(v.catalogue?.items[0].priceNote, "Price shown to BECCI members");
  assert.equal(v.catalogue?.totalPublic, 3);
  const out = json(v);
  for (const s of ["Secret recipe", "999", "777", "Bulk order", "320"]) assert.ok(!out.includes(s), `leaked ${s}`);
  assert.equal(v.services?.items[0].detail, "3-hour session · ₹600 per person · Hyderabad (in person)");
});

test("catalogue: members see members items and prices, never private", () => {
  const v = buildView(sourceOf(bizMember, bizRow("public"), catItems), {}, "member").view;
  assert.ok(v.catalogue?.items.some((i) => i.name === "Bulk order" && i.priceNote === "Price on request"));
  assert.equal(v.catalogue?.items.find((i) => i.name === "Avakaya pickle")?.price, "From ₹320");
  const out = json(v);
  assert.ok(!out.includes("Secret recipe") && !out.includes("777"));
});

test("catalogue: members-only business caps every item", () => {
  const v = buildView(sourceOf(bizMember, bizRow("members"), catItems), {}, "public").view;
  assert.equal(v.catalogue, undefined);
  assert.equal(v.services, undefined);
});

// ---- Digital presence (N1) + networking (O1–O4) ----
import { normaliseLink } from "../src/lib/presence";

test("normaliseLink accepts platform links and rejects foreign hosts", () => {
  assert.deepEqual(normaliseLink("instagram", "@lakshmis.kitchen"), { url: "https://instagram.com/lakshmis.kitchen", display: "@lakshmis.kitchen" });
  assert.equal((normaliseLink("instagram", "https://www.instagram.com/abc/") as { url: string }).url, "https://instagram.com/abc");
  assert.ok("error" in normaliseLink("facebook", "facebok.com/lakshmi"));
  assert.ok("error" in normaliseLink("linkedin", "https://evil.example/in/x"));
  assert.ok("error" in normaliseLink("website", "javascript:alert(1)"));
  assert.ok("error" in normaliseLink("website", "https://user:pass@example.in"));
  assert.equal((normaliseLink("whatsapp", "+91 98480 12345") as { url: string }).url, "https://wa.me/919848012345");
  assert.ok("error" in normaliseLink("whatsapp", "12345"));
});

const pm = (bdp: Record<string, unknown>) => member({ roles: ["business"], primaryRole: "business", profiles: { professional: { skills: ["Compliance"] } }, aspirations: ["Mentoring"], ...bdp });
const links = [
  { id: "a", platform: "instagram", url: "https://instagram.com/lk", display: "@lk", label: "", belongsTo: "biz1", vis: "public" },
  { id: "b", platform: "linkedin", url: "https://linkedin.com/in/lk", display: "linkedin.com/in/lk", label: "", belongsTo: "me", vis: "members" },
  { id: "c", platform: "whatsapp", url: "https://wa.me/919848012345", display: "+91 98480 •••45", label: "", belongsTo: "biz1", vis: "request" },
  { id: "d", platform: "facebook", url: "https://facebook.com/other", display: "facebook.com/other", label: "", belongsTo: "biz2", vis: "public" },
];

test("presence: visibility, contact-on-request and other businesses' links are filtered", () => {
  const src = sourceOf(pm({ presence: links }), { ...bizRow("public"), id: "biz1" });
  const pub = buildView(src, {}, "public").view.presence?.links.map((l) => l.label);
  assert.deepEqual(pub, ["Website", "Instagram"]);
  const mem = buildView(src, {}, "member").view.presence?.links.map((l) => l.label);
  assert.deepEqual(mem, ["Website", "Instagram", "LinkedIn"]);
  assert.ok(!json(buildView(src, {}, "member")).includes("wa.me"), "contact-on-request WhatsApp leaked");
  assert.ok(!json(buildView(src, {}, "member")).includes("facebook.com/other"), "non-primary business link leaked");
  const hidden = buildView(sourceOf(pm({ presence: links }), { ...bizRow("members"), id: "biz1" }), {}, "public").view.presence;
  assert.equal(hidden, undefined, "members-only business links shown publicly");
});

test("networking: configured lists replace derived ones and respect visibility and switches", () => {
  const n = { offer: ["Products", "Training"], offerVis: "public", seek: ["Distributors"], seekVis: "members", availability: ["Accepting orders"], availabilityVis: "public", scope: "south" };
  const src = sourceOf(pm({ networking: n }));
  const pub = buildView(src, {}, "public").view.networking;
  assert.deepEqual(pub?.offer, ["Products", "Training"]);
  assert.deepEqual(pub?.seek, []);
  assert.equal(pub?.availability, "Accepting orders · South India");
  assert.deepEqual(buildView(src, {}, "member").view.networking?.seek, ["Distributors"]);
  const off = buildView(sourceOf(pm({ networking: { ...n, offerOn: false, availabilityVis: "private" } })), {}, "public").view.networking;
  assert.equal(off, undefined);
  assert.ok(!json(buildView(src, {}, "public")).includes("Compliance"), "derived skills shown despite configured preferences");
});

test("credentials: self-declared only, visibility respected", () => {
  const creds = [
    { id: "a1", title: "FSSAI hygiene training certificate", issuer: "FSSAI", year: "2024", vis: "public" },
    { id: "a2", title: "Women Entrepreneurs Fair award", issuer: "", year: "2025", vis: "members" },
    { id: "a3", title: "Private note certificate", issuer: "", year: "", vis: "private" },
  ];
  const src = sourceOf(pm({ credentials: creds }));
  const pub = buildView(src, {}, "public").view.credentials?.items;
  assert.deepEqual(pub?.map((c) => c.title), ["FSSAI hygiene training certificate"]);
  assert.equal(pub?.[0].badge.kind, "self-declared");
  assert.equal(buildView(src, {}, "member").view.credentials?.items.length, 2);
  assert.ok(!json(buildView(src, {}, "member")).includes("Private note"));
  // Credentials are self-declared only: no credential may carry a "verified" badge (the identity block has its own KYC flag).
  assert.ok(buildView(src, {}, "member").view.credentials?.items.every((c) => c.badge.kind === "self-declared"));
});

test("privacy P1: headline, education and derived skills follow section visibility", () => {
  const base = { roles: ["student", "professional"], primaryRole: "student", aspirations: ["Mentoring"],
    profiles: { student: { institution: "Osmania University", course: "MBA" }, professional: { skills: ["Compliance"] } } };
  const src = sourceOf(member({ ...base, privacy: { headline: "members", education: "members", skills: "private" } }));
  const pub = buildView(src, {}, "public").view;
  assert.equal(pub.person.headline, "BECCI member");
  assert.deepEqual(pub.person.roles, []);
  assert.equal(pub.education, undefined);
  assert.equal(pub.networking, undefined);
  const mem = buildView(src, {}, "member").view;
  assert.equal(mem.person.headline, "MBA student, Osmania University");
  assert.equal(mem.education?.institution, "Osmania University");
  assert.equal(mem.networking, undefined, "private skills must not reach members");
});

// ---- Operating hours + Locations & service area → Passport ----
import { cleanLocation } from "../src/lib/business";

const hoursData = {
  mode: "set", vis: "public", note: "Lunch break 1–2 pm",
  closures: [{ date: "2099-08-15", label: "Independence Day" }, { date: "2020-01-01", label: "Old closure" }],
  days: {
    mon: { open: true, slots: [{ from: "09:30", to: "18:30" }] }, tue: { open: true, slots: [{ from: "09:30", to: "18:30" }] },
    wed: { open: true, slots: [{ from: "09:30", to: "18:30" }] }, thu: { open: true, slots: [{ from: "09:30", to: "18:30" }] },
    fri: { open: true, slots: [{ from: "09:30", to: "18:30" }] }, sat: { open: true, slots: [{ from: "10:00", to: "14:00" }] },
    sun: { open: false, slots: [] },
  },
};
const locData = [
  { id: "loc1", name: "Begumpet Kitchen", kind: "unit", line1: "Plot 12, Prakash Nagar", area: "Begumpet", city: "Hyderabad", district: "Hyderabad", state: "Telangana", pin: "500016", show: "area", vis: "public" },
  { id: "loc2", name: "Secret Home", kind: "home", line1: "Flat 4B", area: "Road No. 12", city: "Banjara Hills", district: "Hyderabad", state: "Telangana", pin: "500034", show: "full", vis: "public" },
  { id: "loc3", name: "Godown", kind: "warehouse", line1: "Plot 88, IDA", area: "Jeedimetla", city: "Hyderabad", district: "Medchal-Malkajgiri", state: "Telangana", pin: "500055", show: "full", vis: "members" },
  { id: "loc4", name: "Private Store", kind: "shop", line1: "99 Hidden St", area: "Hidden Area", city: "Hyderabad", district: "Hyderabad", state: "Telangana", pin: "500001", show: "full", vis: "private" },
];
const saData = { scope: "state", places: ["Telangana", "Andhra Pradesh"], delivery: true, vis: "public" };

test("hours & locations: grouped hours, upcoming closures, home address stripped", () => {
  const v = buildView(sourceOf(bizMember, bizRow("public", { hours: hoursData, locations: locData, serviceArea: saData })), {}, "public").view;
  assert.ok(v.sections.includes("hours") && v.sections.includes("locations"));
  assert.equal(v.hours?.lines[0], "Mon – Fri · 9:30 am – 6:30 pm");
  assert.equal(v.hours?.lines[1], "Sat · 10:00 am – 2:00 pm");
  assert.equal(v.hours?.lines[2], "Sun · Closed");
  assert.equal(v.hours?.lines[3], "Lunch break 1–2 pm");
  assert.ok(v.hours?.lines.some((l) => l.includes("Independence Day")) && !v.hours?.lines.some((l) => l.includes("Old closure")));
  assert.equal(v.hours?.serviceArea, "Across Telangana, Andhra Pradesh · Delivers or travels to customers");
  assert.equal(v.enterprise?.serves, v.hours?.serviceArea);
  assert.deepEqual(v.locations?.lines, ["Begumpet Kitchen · Begumpet, Hyderabad", "Home-based business · Hyderabad, Telangana"]);
  const out = json(v);
  for (const s of ["Plot 12", "500016", "Flat 4B", "Banjara Hills", "500034", "Secret Home", "Godown", "Jeedimetla", "Private Store", "99 Hidden St"]) {
    assert.ok(!out.includes(s), `public view leaked ${s}`);
  }
});

test("hours & locations: members see members-only locations, never private or home address", () => {
  const v = buildView(sourceOf(bizMember, bizRow("public", { hours: { ...hoursData, vis: "members" }, locations: locData, serviceArea: { ...saData, vis: "private" } })), {}, "member").view;
  assert.ok(v.hours && v.hours.lines.length > 0 && v.hours.serviceArea === null);
  assert.ok(v.locations?.lines.some((l) => l.includes("Godown · Plot 88, IDA, Jeedimetla, Hyderabad 500055")));
  const out = json(v);
  for (const s of ["Flat 4B", "Banjara Hills", "Private Store", "99 Hidden St", "Across Telangana"]) assert.ok(!out.includes(s), `member view leaked ${s}`);
});

test("hours & locations: members-only business hides hours and locations from public", () => {
  const v = buildView(sourceOf(bizMember, bizRow("members", { hours: hoursData, locations: locData, serviceArea: saData })), {}, "public").view;
  assert.equal(v.hours, undefined);
  assert.equal(v.locations, undefined);
});

test("cleanLocation forces home-address match to home and drops street/city/pin", () => {
  const r = cleanLocation(
    { kind: "office", name: "My Flat", line1: "Flat 4B, Road No 12", area: "Banjara Hills", city: "Hyderabad", district: "Hyderabad", state: "Telangana", pin: "500034", show: "full", vis: "public" },
    { street: "Flat 4B, Road No 12", area: "Banjara Hills", city: "Hyderabad", pin: "500034" },
    ["Telangana"],
  );
  assert.equal(r.becameHome, true);
  assert.equal(r.location.kind, "home");
  assert.equal(r.location.line1, "");
  assert.equal(r.location.pin, "");
});
