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

// ---- Consortium Builder ----
import { canMove, canSeeConsortium, checkConsortium, LEAD_MOVES as CON_LEAD, MOD_MOVES as CON_MOD, splitCaps } from "../src/lib/consortium";
const C = { name: "Spice alliance", purpose: "Pool warehousing and transport to supply a bulk spice order across Telangana.", capabilities: ["Warehouse"], coverage: "", timeline: "", visibility: "open" };
test("consortium: formed needs another accepted participant; leads cannot suspend", () => {
  assert.ok(canMove("open", "formed", 0));
  assert.equal(canMove("open", "formed", 1), null);
  assert.ok(canMove("draft", "formed", 3));
  assert.ok(!Object.values(CON_LEAD).flat().includes("suspended"));
  assert.deepEqual(CON_MOD.suspended, ["open"]);
});
test("consortium: invitation-only and drafts are hidden from non-participants", () => {
  const me = { id: "m2", active: true };
  assert.equal(canSeeConsortium({ leadId: "m1", status: "open", visibility: "open" }, me), true);
  assert.equal(canSeeConsortium({ leadId: "m1", status: "open", visibility: "invite" }, me), false);
  assert.equal(canSeeConsortium({ leadId: "m1", status: "draft", visibility: "open" }, me), false);
  assert.equal(canSeeConsortium({ leadId: "m1", status: "open", visibility: "open" }, { ...me, active: false }), false);
  assert.equal(canSeeConsortium({ leadId: "m1", status: "suspended", visibility: "invite" }, { ...me, part: { status: "accepted" } }), true);
  assert.equal(canSeeConsortium({ leadId: "m1", status: "open", visibility: "invite" }, { ...me, part: { status: "removed" } }), false);
});
test("consortium: validation and contact details", () => {
  assert.deepEqual(checkConsortium(C), {});
  assert.ok(checkConsortium({ ...C, capabilities: [] }).capabilities);
  assert.ok(checkConsortium({ ...C, purpose: C.purpose + " Call 9876543210." }).purpose);
  assert.deepEqual(splitCaps("A, B\nA\n\n"), ["A", "B"]);
});

// ---- Business Impact Ledger ----
import { checkOutcome, checkVerification, claimKey, OWNER_MOVES as OUT_OWNER, reviewConflict, summarize, type OutInput } from "../src/lib/impact";
const O = (o: Partial<OutInput> = {}): OutInput => ({ type: "supply", title: "Supply order from a hotel", details: "Monthly supply of packaged spices to a hotel chain.", outcomeDate: "2026-12-01", value: 250000, jobs: 2, customers: 1, counterparty: "", source: "direct", sourceRef: "", evidenceNote: "", ...o });
test("ledger: submission needs evidence, a past date and a figure", () => {
  assert.deepEqual(checkOutcome(O({ details: "" }), false, "2026-12-11"), {});
  assert.ok(checkOutcome(O(), true, "2026-12-11").evidenceNote);
  assert.deepEqual(checkOutcome(O(), true, "2026-12-11", 1), {});
  assert.ok(checkOutcome(O({ outcomeDate: "2026-12-12" }), true, "2026-12-11", 1).outcomeDate);
  assert.ok(checkOutcome(O({ outcomeDate: "2023-12-10" }), true, "2026-12-11", 1).outcomeDate);
  assert.ok(checkOutcome(O({ value: 0, jobs: 0, customers: 0 }), true, "2026-12-11", 1).value);
  assert.ok(checkOutcome(O({ source: "referral" }), false, "2026-12-11").sourceRef);
  assert.ok(checkOutcome(O({ value: NaN }), false, "2026-12-11").value);
});
test("ledger: one claim per transaction and type; direct outcomes hold no claim", () => {
  assert.equal(claimKey("consortium", "c1", "supply"), "consortium:c1:supply");
  assert.equal(claimKey("direct", "", "supply"), null);
});
test("ledger: verification never exceeds the claim; reviewers cannot review their own or a party's outcome", () => {
  assert.equal(checkVerification({ value: 100, jobs: 2 }, { value: 80, jobs: 2 }), null);
  assert.ok(checkVerification({ value: 100, jobs: 2 }, { value: 120, jobs: 2 }));
  assert.ok(reviewConflict("a", { memberId: "a", parties: "[]" }));
  assert.ok(reviewConflict("b", { memberId: "a", parties: '["b"]' }));
  assert.ok(!reviewConflict("c", { memberId: "a", parties: '["b"]' }));
  assert.ok(!Object.values(OUT_OWNER).flat().includes("verified"));
});
test("ledger: verified totals use only verified outcomes at the reviewer's figures", () => {
  const r = (status: string, value: number, verifiedValue = 0) => ({ status, type: "supply", value, jobs: 1, customers: 0, verifiedValue, verifiedJobs: status === "verified" ? 1 : 0 });
  const s = summarize([r("verified", 100, 80), r("submitted", 500), r("draft", 900), r("rejected", 700), r("withdrawn", 50)]);
  assert.equal(s.verifiedValue, 80); assert.equal(s.verified, 1); assert.equal(s.pendingClaimed, 500); assert.equal(s.selfReported, 900); assert.equal(s.rejected, 1); assert.equal(s.recorded, 4);
});
