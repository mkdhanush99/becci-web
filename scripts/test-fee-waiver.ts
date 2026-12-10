// Unit tests for the initial fee waiver rules (src/lib/fee-waiver.ts). Run: npx tsx --test scripts/test-fee-waiver.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkPolicy, quote, type Policy } from "../src/lib/fee-waiver";

const P = (o: Partial<Policy> = {}): Policy => ({ version: 3, enabled: true, title: "Launch waiver", mode: "full", value: 0, categories: "[1,2]", windowFrom: "", windowTo: "", cap: null, approvalRef: "EC-2026-14", approvedOn: "2026-11-01", ...o });
const C = (o = {}) => ({ categoryId: 1, fee: 5000, submittedDay: "2026-12-01", alreadyWaived: false, usedUnderVersion: 0, ...o });

test("no policy or disabled: full fee payable", () => {
  for (const p of [null, P({ enabled: false })]) { const q = quote(p, C()); assert.equal(q.eligible, false); assert.equal(q.payable, 5000); assert.equal(q.waived, 0); }
});
test("full, percent and amount", () => {
  assert.deepEqual([quote(P(), C()).waived, quote(P(), C()).payable], [5000, 0]);
  assert.deepEqual([quote(P({ mode: "percent", value: 50 }), C({ fee: 2999 })).waived, quote(P({ mode: "percent", value: 50 }), C({ fee: 2999 })).payable], [1499, 1500]);
  assert.equal(quote(P({ mode: "amount", value: 8000 }), C()).waived, 5000); // never more than the fee
  assert.equal(quote(P({ mode: "amount", value: 1000 }), C()).payable, 4000);
});
test("applies once, to covered categories, inside the window and the cap", () => {
  assert.equal(quote(P(), C({ alreadyWaived: true })).eligible, false);
  assert.equal(quote(P(), C({ categoryId: 9 })).eligible, false);
  assert.equal(quote(P({ windowFrom: "2026-12-02" }), C()).eligible, false);
  assert.equal(quote(P({ windowTo: "2026-11-30" }), C()).eligible, false);
  assert.equal(quote(P({ windowFrom: "2026-12-01", windowTo: "2026-12-01" }), C()).eligible, true);
  assert.equal(quote(P({ cap: 2 }), C({ usedUnderVersion: 2 })).eligible, false);
  assert.equal(quote(P({ cap: 2 }), C({ usedUnderVersion: 1 })).eligible, true);
  assert.equal(quote(P(), C({ fee: 0 })).eligible, false);
});
test("switching on needs an approval reference, date and categories", () => {
  const base = { enabled: true, title: "Launch waiver", mode: "full", value: 0, categories: "[1]", windowFrom: "", windowTo: "", cap: null, approvalRef: "EC-2026-14", approvedOn: "2026-11-01" };
  assert.equal(checkPolicy(base), null);
  assert.match(checkPolicy({ ...base, approvalRef: "" })!, /approval reference/);
  assert.match(checkPolicy({ ...base, approvedOn: "" })!, /date BECCI approved/);
  assert.match(checkPolicy({ ...base, categories: "[]" })!, /at least one category/);
  assert.equal(checkPolicy({ ...base, enabled: false, approvalRef: "", categories: "[]" }), null); // a draft may be saved switched off
  assert.match(checkPolicy({ ...base, mode: "percent", value: 0 })!, /percentage/);
  assert.match(checkPolicy({ ...base, windowFrom: "2026-12-10", windowTo: "2026-12-01" })!, /start date is after/);
  assert.match(checkPolicy({ ...base, cap: 0 })!, /limit/);
});
