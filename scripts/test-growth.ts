// Unit tests for the signature growth features' pure rules. Run: npx tsx --test scripts/test-growth.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { canView, checkOpportunity, effectiveStatus, MOD_MOVES, OWNER_MOVES, SOURCE_LABEL, type OppInput } from "../src/lib/exchange-opportunity";
import { mayAct } from "../src/lib/growth-policy";

const I = (o: Partial<OppInput> = {}): OppInput => ({ title: "Distributors wanted for spices", category: "distributorship", description: "We are looking for distributors in Warangal with warehousing for packaged spices.", organisation: "Test Foods", state: "Telangana", district: "Warangal", location: "", industry: "Trading & Distribution", capability: "Warehouse and vehicles", estimate: "", eligibility: "", closesOn: "2027-01-31", contactPref: "platform", visibility: "members", source: "member", sourceUrl: "", ...o });

test("drafts need only a title; submission checks every field", () => {
  assert.deepEqual(checkOpportunity(I({ description: "" }), false, "2026-12-11"), {});
  assert.ok(checkOpportunity(I({ description: "short" }), true, "2026-12-11").description);
  assert.deepEqual(checkOpportunity(I(), true, "2026-12-11"), {});
});
test("closing date must be in the future and within a year", () => {
  assert.ok(checkOpportunity(I({ closesOn: "2026-12-11" }), true, "2026-12-11").closesOn);
  assert.ok(checkOpportunity(I({ closesOn: "2028-01-01" }), true, "2026-12-11").closesOn);
});
test("contact details are refused in the text; external sources need an https link", () => {
  assert.ok(checkOpportunity(I({ description: "Call 9876543210 for the distributorship opportunity details now." }), true, "2026-12-11").description);
  assert.ok(checkOpportunity(I({ description: "Mail owner@example.com for the distributorship opportunity details." }), true, "2026-12-11").description);
  assert.ok(checkOpportunity(I({ source: "external", sourceUrl: "" }), true, "2026-12-11").sourceUrl);
  assert.deepEqual(checkOpportunity(I({ source: "external", sourceUrl: "https://eprocure.gov.in/x" }), true, "2026-12-11"), {});
});
test("live opportunities past the closing date read as expired", () => {
  assert.equal(effectiveStatus({ status: "published", closesOn: "2026-12-10" }, "2026-12-11"), "expired");
  assert.equal(effectiveStatus({ status: "published", closesOn: "2026-12-11" }, "2026-12-11"), "published");
  assert.equal(effectiveStatus({ status: "submitted", closesOn: "2026-12-01" }, "2026-12-11"), "submitted");
});
test("visibility: unpublished only to owner; active-only to active members", () => {
  const o = { ownerId: "a", status: "submitted", visibility: "members", closesOn: "2099-01-01" };
  assert.equal(canView(o, { id: "a", active: true, responded: false }), true);
  assert.equal(canView(o, { id: "b", active: true, responded: false }), false);
  const p = { ...o, status: "published", visibility: "active" };
  assert.equal(canView(p, { id: "b", active: false, responded: false }), false);
  assert.equal(canView(p, { id: "b", active: true, responded: false }), true);
  assert.equal(canView({ ...p, status: "suspended" }, { id: "b", active: true, responded: true }), true);
});
test("state machine: owners cannot publish; moderators cannot publish drafts", () => {
  assert.ok(!Object.values(OWNER_MOVES).flat().includes("published"));
  assert.equal(MOD_MOVES.draft, undefined);
  assert.ok(MOD_MOVES.submitted?.includes("published"));
});
test("source labels never claim verification unless a moderator set it", () => {
  assert.equal(SOURCE_LABEL({ source: "member", officialVerified: false }), "Member-submitted");
  assert.equal(SOURCE_LABEL({ source: "external", officialVerified: false }), "Externally sourced");
  assert.equal(SOURCE_LABEL({ source: "external", officialVerified: true }), "Officially verified");
});
test("only active members act", () => {
  assert.equal(mayAct({ role: "member", status: "ACTIVE" }), true);
  assert.equal(mayAct({ role: "member", status: "APPROVED" }), false);
  assert.equal(mayAct({ role: "admin", status: "ACTIVE" }), false);
});
