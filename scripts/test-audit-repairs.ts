// Unit tests for the engineering-audit repairs (stages 6-9 and the security items named in the audit).
// Run: npm run test:audit-repairs
import { test } from "node:test";
import assert from "node:assert/strict";
import { connectionDecisionError } from "../src/lib/networking";
import { checkJoinKyc, signJoinKyc } from "../src/lib/join-kyc";

const A = "member-a", B = "member-b", C = "member-c";
const req = (status: string, days = 10) => ({ fromId: A, toId: B, status, expiresAt: new Date(Date.now() + days * 864e5) });

test("connection: the recipient accepts or declines only a pending, unexpired request", () => {
  assert.equal(connectionDecisionError(req("pending"), B, "approved"), null);
  assert.equal(connectionDecisionError(req("pending"), B, "rejected"), null);
  assert.ok(connectionDecisionError(req("pending", -1), B, "approved"), "expired request accepted");
  assert.ok(connectionDecisionError(req("pending"), A, "approved"), "sender approved own request");
});
test("connection: a removed or declined request cannot be re-approved", () => {
  for (const s of ["revoked", "rejected", "approved", "blocked"]) assert.ok(connectionDecisionError(req(s), B, "approved"), `re-approved from ${s}`);
});
test("connection: a blocked sender cannot lift the block; the blocker can", () => {
  assert.ok(connectionDecisionError(req("blocked"), A, "revoked"), "blocked sender lifted the block");
  assert.equal(connectionDecisionError(req("blocked"), B, "revoked"), null);
  assert.ok(connectionDecisionError(req("blocked"), B, "blocked"), "blocked twice");
});
test("connection: either side removes a live connection; outsiders never", () => {
  assert.equal(connectionDecisionError(req("approved"), A, "revoked"), null);
  assert.equal(connectionDecisionError(req("approved"), B, "revoked"), null);
  assert.equal(connectionDecisionError(req("pending"), A, "revoked"), null);
  assert.ok(connectionDecisionError(req("approved"), C, "revoked"));
  assert.ok(connectionDecisionError(req("revoked"), A, "revoked"), "ended connection removed again");
});

test("join KYC: a form-supplied verified flag without the server signature is refused", () => {
  assert.equal(checkJoinKyc({ verified: true, ref: "x", at: new Date().toISOString(), method: "digilocker" }), null);
  assert.equal(checkJoinKyc({ verified: true }), null);
  assert.equal(checkJoinKyc(undefined), null);
});
test("join KYC: the server's signature passes; any change to it fails", () => {
  const k = signJoinKyc("dl-123");
  assert.deepEqual(checkJoinKyc(k), { verified: true, ref: "dl-123", at: k.at, method: "digilocker" });
  assert.equal(checkJoinKyc({ ...k, ref: "dl-999" }), null);
  assert.equal(checkJoinKyc({ ...k, sig: k.sig.slice(0, -2) + "AA" }), null);
});
test("join KYC: a signature older than a day is refused", () => {
  const old = signJoinKyc("dl-1", new Date(Date.now() - 25 * 3600_000).toISOString());
  assert.equal(checkJoinKyc(old), null);
});
