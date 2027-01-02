// Unit tests for the audit's P2 repairs. Run: npm run test:p2-repairs
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
process.env.DATA_ENCRYPTION_KEY = "ab".repeat(32);
import { draftFrom, draftText } from "../src/lib/draft";
import { encryptFolder, isSealed, seal, unseal } from "../src/lib/file-crypt";
import { settingProblems, strictEnv } from "../src/lib/secrets";

test("drafts: private details are left out at every level, ordinary answers are kept", () => {
  const t = draftText({ firstName: "Asha", dob: "1990-01-01", mobile: "9876500000", communityId: "12", kyc: { ok: 1 }, docs: { a: "x" }, businesses: [{ name: "Mill", pan: "ABCDE1234F", partners: [{ name: "Ravi", phone: "9", din: "1" }] }] });
  for (const x of ["1990", "98765", "12\"", "kyc", "docs", "ABCDE", "din", "phone"]) assert.ok(!t.includes(x), x);
  assert.deepEqual(draftFrom(t), { firstName: "Asha", businesses: [{ name: "Mill", partners: [{ name: "Ravi" }] }] });
  assert.ok(draftText({ mobile: "9" }, ["mobile"]).includes('"mobile":"9"'));
});
test("drafts: forgotten after 7 days; drafts saved before this change are not used", () => {
  const now = Date.now(), t = draftText({ a: 1 }, [], now);
  assert.deepEqual(draftFrom(t, now + 6 * 864e5), { a: 1 });
  assert.equal(draftFrom(t, now + 8 * 864e5), null);
  for (const x of [JSON.stringify({ firstName: "Asha", dob: "1990" }), JSON.stringify({ v: { a: 1 } }), "{bad", "", null]) assert.equal(draftFrom(x), null);
});
test("files: stored bytes are unreadable, come back unchanged, and a changed file is refused", () => {
  const plain = Buffer.from("%PDF-1.4 private certificate"), s = seal(plain);
  assert.ok(isSealed(s) && !s.includes("PDF") && !s.includes("private"));
  assert.ok(unseal(s).equals(plain));
  assert.ok(unseal(plain).equals(plain), "a file from before is still read");
  const bad = Buffer.from(s); bad[bad.length - 1] ^= 1; assert.throws(() => unseal(bad));
  assert.ok(!seal(plain).equals(seal(plain)), "never the same bytes twice");
});
test("files: existing uploads are converted once, other files are left alone", async () => {
  const d = mkdtempSync(join(tmpdir(), "p2-")), f = `${"a".repeat(32)}.pdf`;
  try {
    mkdirSync(join(d, "uploads")); mkdirSync(join(d, "engine"));
    for (const at of [join(d, f), join(d, "uploads", f)]) writeFileSync(at, "%PDF-1.4 x", { mode: 0o644 });
    writeFileSync(join(d, "logo.png"), "public"); writeFileSync(join(d, "becci-1.db"), "db");
    assert.equal(await encryptFolder(d), 1); assert.equal(await encryptFolder(d, true), 1); assert.equal(await encryptFolder(d, true), 0);
    for (const at of [join(d, f), join(d, "uploads", f)]) { assert.ok(isSealed(readFileSync(at))); assert.equal(unseal(readFileSync(at)).toString(), "%PDF-1.4 x"); assert.equal(statSync(at).mode & 0o777, 0o600); }
    assert.equal(readFileSync(join(d, "logo.png"), "utf8"), "public"); assert.equal(readFileSync(join(d, "becci-1.db"), "utf8"), "db");
    assert.ok(!readdirSync(d).some((x) => x.endsWith(".sealing")));
  } finally { rmSync(d, { recursive: true }); }
});
test("settings: a server needs every one; only a run that says so is a development run", () => {
  const good = { DATABASE_URL: "file:/x", UPLOAD_DIR: "/u", NEXT_PUBLIC_SITE_URL: "https://x", CRON_SECRET: "c", OTP_SECRET: "s".repeat(32), DATA_ENCRYPTION_KEY: "ab".repeat(32) };
  assert.deepEqual(settingProblems(good), []);
  for (const k of Object.keys(good)) assert.ok(settingProblems({ ...good, [k]: "" }).some((x) => x.startsWith(k)), k);
  assert.equal(settingProblems({ ...good, OTP_SECRET: "short" }).length, 1); assert.equal(settingProblems({ ...good, DATA_ENCRYPTION_KEY: "abc" }).length, 1);
  assert.ok(!JSON.stringify(settingProblems({ ...good, OTP_SECRET: "short" })).includes("short\""));
  assert.equal(strictEnv({ NODE_ENV: "production" }), true); assert.equal(strictEnv({ NODE_ENV: "production", APP_ENV: "production" }), true);
  assert.equal(strictEnv({ NODE_ENV: "production", APP_ENV: "development" }), false); assert.equal(strictEnv({ NODE_ENV: "development" }), false);
});
