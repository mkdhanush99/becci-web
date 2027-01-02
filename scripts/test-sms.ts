// Unit tests: Fast2SMS DLT request shape, number normalisation, error handling (no network).
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildFast2SmsBody, cleanVar, normaliseIndianMobile, sendFast2Sms, FAST2SMS_URL } from "../src/lib/sms-fast2sms";

const cfg = { apiKey: "k_test", senderId: "BECCIN", messageId: "123456" };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

test("normalises Indian mobiles", () => {
  for (const m of ["9876543210", "+91 98765 43210", "919876543210", "09876543210"]) assert.equal(normaliseIndianMobile(m), "9876543210");
  for (const m of ["12345", "5876543210", "98765432101"]) assert.throws(() => normaliseIndianMobile(m));
});

test("DLT body uses route dlt, sender, message id and ordered variables", () => {
  assert.deepEqual(buildFast2SmsBody(cfg, "9876543210", ["Ravi", "https://member.becci.in/i/x"]), {
    route: "dlt", sender_id: "BECCIN", message: "123456", variables_values: "Ravi|https://member.becci.in/i/x", numbers: "9876543210", flash: 0,
  });
  assert.equal(cleanVar("a|b"), "a b");
  assert.equal(cleanVar("x".repeat(40)).length, 30);
});

test("sends key in authorization header and accepts return:true", async () => {
  let seen: { url: string; init: RequestInit } | undefined;
  await sendFast2Sms(cfg, "9876543210", ["4821"], async (url, init) => { seen = { url, init }; return json(200, { return: true, request_id: "r1", message: ["SMS sent successfully."] }); });
  assert.equal(seen!.url, FAST2SMS_URL);
  assert.equal((seen!.init.headers as Record<string, string>).authorization, "k_test");
  assert.equal(JSON.parse(String(seen!.init.body)).variables_values, "4821");
});

test("failure reports status only, never the code or body", async () => {
  await assert.rejects(sendFast2Sms(cfg, "9876543210", ["4821"], async () => json(401, { return: false, status_code: 412, message: "Invalid Authentication 4821" })), (e: Error) => {
    assert.match(e.message, /HTTP 401 code 412/); assert.doesNotMatch(e.message, /4821|Invalid/); return true;
  });
  await assert.rejects(sendFast2Sms(cfg, "9876543210", ["1"], async () => json(200, { return: false })), /Fast2SMS failed/);
  await assert.rejects(sendFast2Sms({ ...cfg, messageId: "" }, "9876543210", ["1"], async () => json(200, { return: true })), /required/);
});
