// Unit tests for admin jurisdiction rules (src/lib/jurisdiction.ts). Run: npx tsx --test scripts/test-jurisdiction.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { inScope, memberWhere, parseScopeInput, scopeOf } from "../src/lib/jurisdiction";
import { canAct, canSee } from "../src/lib/admin-roles";

const TG = { state: "Telangana", district: "Hyderabad" }, TGW = { state: "Telangana", district: "Warangal" }, AP = { state: "Andhra Pradesh", district: "Guntur" }, NONE = { state: "", district: "" };

test("national roles are unrestricted", () => {
  for (const r of ["super_admin", "membership_officer", "auditor", "support", ""]) {
    const s = scopeOf({ adminRole: r, adminStates: '["Telangana"]' });
    assert.equal(s.national, true); assert.deepEqual(memberWhere(s), {}); assert.ok(inScope(s, AP) && inScope(s, NONE));
  }
});
test("state administrator sees only assigned states", () => {
  const s = scopeOf({ adminRole: "state_admin", adminStates: '["Telangana"]' });
  assert.ok(inScope(s, TG) && inScope(s, TGW)); assert.ok(!inScope(s, AP)); assert.ok(!inScope(s, NONE));
  assert.deepEqual(memberWhere(s), { state: { in: ["Telangana"] } });
});
test("district administrator sees only assigned districts", () => {
  const s = scopeOf({ adminRole: "district_admin", adminDistricts: '["Telangana/Hyderabad"]' });
  assert.ok(inScope(s, TG)); assert.ok(!inScope(s, TGW)); assert.ok(!inScope(s, AP));
  assert.deepEqual(memberWhere(s), { OR: [{ state: "Telangana", district: "Hyderabad" }] });
});
test("empty or corrupt assignment fails closed", () => {
  for (const s of [scopeOf({ adminRole: "state_admin", adminStates: "[]" }), scopeOf({ adminRole: "state_admin", adminStates: "not json" }), scopeOf({ adminRole: "district_admin", adminDistricts: '["Telangana"]' })]) {
    assert.equal(s.national, false); assert.ok(!inScope(s, TG)); assert.deepEqual(memberWhere(s), { id: { in: [] } });
  }
});
test("scoped roles: capabilities", () => {
  assert.ok(canAct("state_admin", "operations") && canAct("district_admin", "members.reveal"));
  assert.ok(canAct("state_admin", "members.suspend") && !canSee("district_admin", "members.suspend"));
  for (const c of ["admins", "masterdata", "moderation", "system", "enquiries"] as const) assert.ok(!canSee("state_admin", c) && !canSee("district_admin", c));
});
test("parseScopeInput validates names", () => {
  const S = ["Telangana", "Andhra Pradesh"], D = { Telangana: ["Hyderabad", "Warangal"] };
  assert.deepEqual(parseScopeInput("state_admin", "telangana, Andhra Pradesh", S, D), { states: ["Telangana", "Andhra Pradesh"], districts: [] });
  assert.ok("error" in parseScopeInput("state_admin", "Karnatak", S, D));
  assert.ok("error" in parseScopeInput("state_admin", "", S, D));
  assert.deepEqual(parseScopeInput("district_admin", "Telangana/hyderabad; Andhra Pradesh/Guntur", S, D), { states: ["Telangana", "Andhra Pradesh"], districts: ["Telangana/Hyderabad", "Andhra Pradesh/Guntur"] });
  assert.ok("error" in parseScopeInput("district_admin", "Telangana/Nowhere", S, D));
  assert.ok("error" in parseScopeInput("district_admin", "Telangana", S, D));
});
