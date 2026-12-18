// Unit tests: template rendering, escaping, links, plain text, preferences, webhook signatures, alert routing, TOTP.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { TEMPLATES, render, type TemplateKey } from "../src/lib/email/templates";
import { esc, safeUrl } from "../src/lib/email/layout";
import { allows, inQuietHours, PREF_CATEGORIES } from "../src/lib/email/preferences";
import { verifyWebhook } from "../src/lib/email/webhook";
import { recipientsFor } from "../src/lib/email/alert-recipients";
import { validEmail, maskAddress } from "../src/lib/email/logging";
import { totpAt, verifyTotp, base32Encode, base32Decode, newTotpSecret, timeStep } from "../src/lib/totp";
import { canAct, canSee, level } from "../src/lib/admin-roles";

const keys = Object.keys(TEMPLATES) as TemplateKey[];

test("library has at least 30 templates, each with category and sample", () => {
  assert.ok(keys.length >= 30, `only ${keys.length}`);
  for (const k of keys) { assert.ok(TEMPLATES[k].category); assert.ok(TEMPLATES[k].sample); }
});

for (const k of keys) test(`template ${k}: subject, preview, html, text, brand, footer`, () => {
  const m = render(k, TEMPLATES[k].sample as never);
  assert.ok(m.subject.length > 5 && m.subject.length < 120, "subject length");
  assert.ok(m.preview.length > 5, "preview");
  assert.match(m.html, /<!doctype html>/i);
  assert.match(m.html, /becci-logo-white\.png/, "official logo");
  assert.match(m.html, /Building Businesses · Building Bharat/);
  assert.match(m.html, /H No\.1-10-176, AltF Green Tower, Main Road, Begumpet-500016, Telangana, India\./);
  assert.match(m.html, /grievance@becci\.in/);
  if (TEMPLATES[k].category === "invoices") assert.ok(!/\/settings\/communication/.test(m.html) && m.html.includes("sent you an invoice"), "customer email: no member preferences link, explains why it was received");
  else assert.match(m.html, /\/settings\/communication/, "preferences link");
  assert.doesNotMatch(m.html + m.text, /undefined|\[object Object\]|NaN/, "no broken interpolation");
  assert.ok(m.text.includes("Registered Office") && !/<[a-z]/i.test(m.text), "plain text has footer and no tags");
  for (const href of m.html.matchAll(/href="([^"]+)"/g)) assert.match(href[1], /^(https?:|mailto:)/, `bad link ${href[1]}`);
});

test("dynamic values are HTML-escaped", () => {
  const m = render("connection", { name: `<script>alert(1)</script>`, from: `"Evil" <img src=x onerror=1>` });
  assert.doesNotMatch(m.html, /<script>|<img src=x/);
  assert.match(m.html, /&lt;script&gt;/);
  assert.equal(esc(`a&b<"'>`), "a&amp;b&lt;&quot;&#39;&gt;");
});

test("unsafe CTA URLs fall back to the portal", () => {
  assert.doesNotMatch(safeUrl("javascript:alert(1)"), /javascript/);
  assert.match(safeUrl("/dashboard"), /^https?:\/\/.+\/dashboard$/);
});

test("long names and missing optional data render", () => {
  const long = "Venkata Satya Narayana Murthy Chowdary Bahujan Enterprises Private Limited ".repeat(3);
  const m = render("welcome", { name: long });
  assert.ok(!m.html.includes("Membership number"), "optional row omitted when missing");
  assert.ok(m.html.includes("Venkata"));
});

test("OTP email shows the code and expiry and warns; welcome claims ACTIVE only by design", () => {
  const m = render("otp", { name: "A", code: "123456", minutes: 10, purpose: "sign in" });
  assert.match(m.html, /123456/); assert.match(m.text, /10 minutes/); assert.match(m.html, /Never share this code/);
});

test("preferences: mandatory always allowed; optional respects choice; announcements need consent", () => {
  for (const c of PREF_CATEGORIES.filter((p) => p.mandatory)) assert.equal(allows({ categories: { [c.key]: false } }, c.key, false).ok, true);
  assert.equal(allows({ categories: { referrals: false } }, "referrals", true).ok, false);
  assert.equal(allows(undefined, "referrals", false).ok, true);
  assert.equal(allows(undefined, "digest", true).ok, false, "digest default off");
  assert.equal(allows({ categories: { announcements: true } }, "announcements", false).ok, false);
  assert.equal(allows({ categories: { announcements: true } }, "announcements", true).ok, true);
});

test("quiet hours are 21:00–08:00 IST", () => {
  assert.equal(inQuietHours(new Date("2026-12-01T16:00:00Z")), true); // 21:30 IST
  assert.equal(inQuietHours(new Date("2026-12-01T06:00:00Z")), false); // 11:30 IST
  assert.equal(inQuietHours(new Date("2026-12-01T02:00:00Z")), true); // 07:30 IST
});

test("webhook signature: valid accepted; tampered, wrong secret and stale rejected", () => {
  const secret = "whsec_" + Buffer.from("test-secret-0123456789").toString("base64");
  const body = JSON.stringify({ type: "email.delivered", data: { email_id: "x" } });
  const ts = String(Math.floor(Date.now() / 1000));
  const sig = createHmac("sha256", Buffer.from(secret.slice(6), "base64")).update(`msg_1.${ts}.${body}`).digest("base64");
  const h = { id: "msg_1", timestamp: ts, signature: `v1,${sig}` };
  assert.equal(verifyWebhook(secret, h, body), true);
  assert.equal(verifyWebhook(secret, h, body + " "), false);
  assert.equal(verifyWebhook("whsec_" + Buffer.from("other").toString("base64"), h, body), false);
  assert.equal(verifyWebhook(secret, { ...h, timestamp: String(Number(ts) - 600) }, body), false);
  assert.equal(verifyWebhook("", h, body), false);
});

test("admin alerts route to role groups, with default fallback", () => {
  const raw = "membership:a@x.in,b@x.in;support:s@x.in;default:d@x.in";
  assert.deepEqual(recipientsFor("membership", raw), ["a@x.in", "b@x.in"]);
  assert.deepEqual(recipientsFor("moderation", raw), ["d@x.in"]);
  assert.deepEqual(recipientsFor("system", ""), []);
});

test("address validation and masking", () => {
  assert.equal(validEmail("p@example.in"), true);
  for (const bad of ["", "no-at", "a@b", "a b@c.in", "<x>@y.in"]) assert.equal(validEmail(bad), false, bad);
  assert.equal(maskAddress("priya@example.in"), "p•••••@example.in");
});

test("TOTP matches RFC 6238 test vector and rejects reuse outside the window", () => {
  const secret = base32Encode(Buffer.from("12345678901234567890"));
  assert.equal(totpAt(secret, Math.floor(59 / 30)), "287082"); // RFC 6238 SHA-1 vector (8-digit 94287082 → last 6)
  assert.equal(base32Decode(secret).toString(), "12345678901234567890");
  const s = newTotpSecret(), now = Date.now();
  assert.equal(verifyTotp(s, totpAt(s, timeStep(now)), now), timeStep(now));
  assert.equal(verifyTotp(s, totpAt(s, timeStep(now) - 5), now), null);
  assert.equal(verifyTotp(s, "12345", now), null);
});

test("admin permission matrix", () => {
  assert.equal(canAct("super_admin", "members.reveal"), true);
  assert.equal(canAct("moderator", "members.reveal"), false);
  assert.equal(level("moderator", "members.view"), "public");
  assert.equal(canSee("auditor", "admins"), true); assert.equal(canAct("auditor", "admins"), false);
  assert.equal(canSee("support", "operations"), false);
  assert.equal(canAct("bogus", "audit"), false);
});
