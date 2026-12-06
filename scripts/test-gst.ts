// Unit tests for GST maths (src/lib/gst.ts). Run: npm run test:gst
import { test } from "node:test";
import assert from "node:assert/strict";
import { amountInWords, calcInvoice, calcLine, financialYear, gstinCheckChar, gstinProblem, hsnProblem, invoiceNumber, parseMilli, parsePaise, rupees } from "../src/lib/gst";

const make = (s: string) => s + gstinCheckChar(s);

test("GSTIN checksum: known valid number passes, one-character change fails", () => {
  assert.equal(gstinProblem("27AAPFU0939F1ZV"), null);
  assert.match(gstinProblem("27AAPFU0939F1ZW")!, /last character/);
  assert.match(gstinProblem("99AAPFU0939F1ZV")!, /state code/);
  assert.match(gstinProblem("27AAPFU0939F1Z")!, /15 characters/);
  assert.equal(gstinProblem(make("36AABCB1234K1Z")), null);
  assert.equal(gstinProblem(" 27aapfu0939f1zv "), null);
});

test("HSN and SAC formats", () => {
  assert.equal(hsnProblem("8471", "goods"), null);
  assert.equal(hsnProblem("84713010", "goods"), null);
  assert.ok(hsnProblem("847", "goods"));
  assert.equal(hsnProblem("998314", "service"), null);
  assert.ok(hsnProblem("8471", "service"));
});

test("intra-state: CGST and SGST are each half the rate", () => {
  const { lines, totals } = calcInvoice([{ qtyMilli: 2000, rate: 50000, discountType: "pct", discountVal: 1000, gstRate: 1800 }], "36", "36");
  assert.deepEqual(lines[0], { gross: 100000, discount: 10000, taxable: 90000, cgst: 8100, sgst: 8100, igst: 0, amount: 106200 });
  assert.equal(totals.interState, false);
  assert.equal(totals.total, 106200);
  assert.equal(totals.roundOff, 0);
});

test("inter-state: IGST at the full rate", () => {
  const { lines, totals } = calcInvoice([{ qtyMilli: 1000, rate: 99999, discountType: "amt", discountVal: 999, gstRate: 1200 }], "36", "29");
  assert.equal(lines[0].taxable, 99000);
  assert.equal(lines[0].igst, 11880);
  assert.equal(lines[0].cgst + lines[0].sgst, 0);
  assert.equal(totals.interState, true);
  assert.equal(totals.beforeRound, 110880);
  assert.equal(totals.total, 110900);
  assert.equal(totals.roundOff, 20);
});

test("rounding, fractional quantity, discount capped at the line value, rate summary", () => {
  const { totals, lines } = calcInvoice([
    { qtyMilli: 1500, rate: 33333, discountType: "pct", discountVal: 0, gstRate: 500 },
    { qtyMilli: 1000, rate: 1000, discountType: "amt", discountVal: 5000, gstRate: 1800 },
    { qtyMilli: 3000, rate: 10000, discountType: "pct", discountVal: 250, gstRate: 500 },
  ], "27", "27");
  assert.equal(lines[0].gross, 50000); // 1.5 × 333.33 = 499.995 → 500.00
  assert.equal(lines[1].discount, 1000);
  assert.equal(lines[1].amount, 0);
  assert.equal(totals.byRate.length, 2);
  assert.equal(totals.byRate[0].rate, 500);
  assert.equal(totals.taxable, 50000 + 0 + 29250);
  assert.equal(totals.total % 100, 0);
  assert.equal(totals.total - totals.beforeRound, totals.roundOff);
});

test("0.25% and 3% rates split into CGST/SGST", () => {
  const l = calcLine({ qtyMilli: 1000, rate: 1000000, discountType: "pct", discountVal: 0, gstRate: 25 }, false);
  assert.equal(l.cgst, 1250); assert.equal(l.sgst, 1250);
  assert.equal(calcLine({ qtyMilli: 1000, rate: 1000000, discountType: "pct", discountVal: 0, gstRate: 300 }, true).igst, 30000);
});

test("parsing amounts and quantities", () => {
  assert.equal(parsePaise("1,234.5"), 123450);
  assert.equal(parsePaise("₹ 10"), 1000);
  assert.equal(parsePaise("1.234"), null);
  assert.equal(parsePaise("-5"), null);
  assert.equal(parseMilli("2.125"), 2125);
  assert.equal(parseMilli("abc"), null);
  assert.equal(rupees(123456789), "₹12,34,567.89");
});

test("financial year and invoice numbers (≤16 characters)", () => {
  assert.equal(financialYear(new Date("2026-03-31T18:30:00Z")), "2026-27"); // 1 Apr 2026 00:00 IST
  assert.equal(financialYear(new Date("2026-03-31T18:29:00Z")), "2025-26"); // 31 Mar 23:59 IST
  assert.equal(financialYear(new Date("2027-01-15T00:00:00Z")), "2026-27");
  const n = invoiceNumber("ABCDE", "2026-27", 42);
  assert.equal(n, "ABCDE/26-27/0042");
  assert.ok(n.length <= 16);
});

test("amount in words, Indian numbering", () => {
  assert.equal(amountInWords(106200), "Rupees One Thousand Sixty Two Only");
  assert.equal(amountInWords(1234567850), "Rupees One Crore Twenty Three Lakh Forty Five Thousand Six Hundred Seventy Eight and Fifty Paise Only");
  assert.equal(amountInWords(10000000), "Rupees One Lakh Only");
});

import { creditDeadline, proRata } from "../src/lib/gst";
test("credit notes: deadline is 30 November after the financial year; pro-rata taxable value", () => {
  assert.equal(creditDeadline("2026-27"), "2027-11-30");
  assert.equal(proRata(135000, 1000, 3000), 45000);
  assert.equal(proRata(100, 1000, 3000), 33);
  assert.equal(proRata(100, 0, 0), 0);
});
