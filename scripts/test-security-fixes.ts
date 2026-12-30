// Unit tests for the audit fixes: PNG size/structure check, linear-ish word wrap, test OTP refused on live.
// Run: npm run test:security-fixes
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { PDFDocument } from "pdf-lib";
import { safePng } from "../src/lib/image-check";
import { Writer, loadAssets } from "../src/lib/pdf/passport-pdf";
import { testOtpEnabled } from "../src/lib/bdp";

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b: Buffer) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type: string, data: Buffer, len = data.length) => {
  const h = Buffer.alloc(8); h.writeUInt32BE(len >>> 0, 0); h.write(type, 4, "ascii");
  const c = Buffer.alloc(4); c.writeUInt32BE(crc(Buffer.concat([Buffer.from(type), data])), 0);
  return Buffer.concat([h, data, c]);
};
const png = (w: number, h: number, idat = deflateSync(Buffer.alloc(0)), idatLen?: number) => {
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", idat, idatLen), chunk("IEND", Buffer.alloc(0))]);
};

test("safePng accepts the real app icon", () => {
  const r = safePng(readFileSync("public/icon-512.png"));
  assert.deepEqual(r, { width: 512, height: 512 });
});
test("safePng refuses a forged 16000x16000 header (the audit's 60-byte attack file)", () => {
  assert.equal(safePng(png(16000, 16000)), null);
});
test("safePng refuses an IDAT whose length field runs past the file", () => {
  assert.equal(safePng(png(10, 10, Buffer.alloc(4), 0xffffffff)), null);
});
test("safePng refuses a truncated file and a file without IEND", () => {
  const ok = png(10, 10);
  assert.ok(safePng(ok));
  assert.equal(safePng(ok.subarray(0, ok.length - 12)), null);
  assert.equal(safePng(ok.subarray(0, 30)), null);
});
test("safePng applies the caller's tighter bound (invoice logo 2048)", () => {
  assert.ok(safePng(png(3000, 1000)));
  assert.equal(safePng(png(3000, 1000), 2048, 4_200_000), null);
});

test("wrap splits a 1500-character word quickly and loses no character", async () => {
  const doc = await PDFDocument.create();
  const a = await loadAssets(doc);
  const w = new Writer(doc, a, a.fonts.serif);
  const word = "x".repeat(1500);
  const t0 = performance.now();
  const lines = w.wrap(word, a.fonts.sans, 10, 200);
  const ms = performance.now() - t0;
  assert.equal(lines.join(""), word);
  for (const l of lines) assert.ok(w.width(l, a.fonts.sans, 10) <= 200);
  assert.ok(ms < 1500, `wrap took ${Math.round(ms)} ms`);
  // Each line is the longest prefix that fits: adding one more character would overflow.
  for (const l of lines.slice(0, -1)) assert.ok(w.width(l + "x", a.fonts.sans, 10) > 200);
});

test("test OTP is refused on the live hosts and the live data folder, whatever APP_ENV says", () => {
  const keep = { ...process.env };
  const set = (e: Record<string, string>) => { for (const k of ["APP_ENV", "ALLOW_TEST_OTP", "NEXT_PUBLIC_SITE_URL", "DATABASE_URL", "UPLOAD_DIR"]) delete process.env[k]; Object.assign(process.env, e); };
  try {
    set({ APP_ENV: "staging", ALLOW_TEST_OTP: "true", NEXT_PUBLIC_SITE_URL: "http://localhost:3000", DATABASE_URL: "file:./prisma/dev.db" });
    assert.equal(testOtpEnabled(), true);
    set({ APP_ENV: "staging", ALLOW_TEST_OTP: "true", NEXT_PUBLIC_SITE_URL: "https://member.becci.in", DATABASE_URL: "file:./prisma/dev.db" });
    assert.equal(testOtpEnabled(), false);
    set({ APP_ENV: "staging", ALLOW_TEST_OTP: "true", NEXT_PUBLIC_SITE_URL: "https://preview.becci.in", DATABASE_URL: "file:/home/u292126229/becci-data/becci.db" });
    assert.equal(testOtpEnabled(), false);
    set({ APP_ENV: "staging", ALLOW_TEST_OTP: "true", NEXT_PUBLIC_SITE_URL: "https://preview.becci.in", DATABASE_URL: "file:/home/u292126229/becci-data-staging/becci.db" });
    assert.equal(testOtpEnabled(), true);
    set({ APP_ENV: "production", ALLOW_TEST_OTP: "true", NEXT_PUBLIC_SITE_URL: "http://localhost:3000" });
    assert.equal(testOtpEnabled(), false);
  } finally { process.env = keep; }
});
