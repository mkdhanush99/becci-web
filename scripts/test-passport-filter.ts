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
  assert.match(cat.note ?? "", /coming soon/);
  assert.equal(cfg.sections.find((s) => s.key === "services")!.on, true);
});

test("new registrant with no roles still yields a valid minimal view", () => {
  const v = buildView(sourceOf(member({})), {}, "public").view;
  assert.deepEqual(v.sections, []);
  assert.equal(v.person.headline, "BECCI member");
});
