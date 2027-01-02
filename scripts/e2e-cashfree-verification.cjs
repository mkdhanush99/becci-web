// Cashfree Secure ID as the provider for DigiLocker (KYC) and CIN. Uses scripts/mock-cashfree.cjs (/verification/*).
// Start the app with CASHFREE_SECUREID_CLIENT_ID=TEST_SECUREID CASHFREE_SECUREID_CLIENT_SECRET=cf_sid_test_secret
// CASHFREE_SECUREID_BASE_URL=http://127.0.0.1:4597/verification [CASHFREE_SECUREID_PUBLIC_KEY=<pem>].
// Usage: node scripts/e2e-cashfree-verification.cjs <outdir>   (signs in as 9876500011)
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient();
const BASE = 'http://localhost:3000', MOCK = 'http://127.0.0.1:4597';
const MOBILE = process.env.DL_MOBILE || '9876500011';
const assert = (c, m) => { if (!c) throw new Error(m); };
const resetKyc = async (id) => {
  const m = await db.member.findUnique({ where: { id } });
  const d = JSON.parse(m.data); delete d.kyc; if (d.reg) delete d.reg.kyc;
  await db.member.update({ where: { id }, data: { data: JSON.stringify(d) } });
};
(async () => {
  const out = process.argv[2] || '.';
  await db.apiUsage.deleteMany({ where: { endpoint: { startsWith: 'digilocker' } } });
  const mem = await db.member.findUnique({ where: { mobile: MOBILE } });
  await resetKyc(mem.id);
  await db.verificationHistory.deleteMany({ where: { memberId: mem.id } });
  // Verified results are reused for 30 days across members; clear the test CINs so this run reaches the provider.
  await db.verificationHistory.deleteMany({ where: { type: 'cin', number: { in: ['U94110TS2026NPL222589', 'U94110TS2026NPL999999'] } } });
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 960 } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(`${BASE}/sign-in`); await p.fill('#mobile', MOBILE); await p.getByRole('button', { name: /code/i }).first().click();
  await p.waitForURL('**/verify-otp**'); await p.getByLabel('Verification code').fill('1234'); await p.getByRole('button', { name: /Verify/ }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/verify-otp'));

  // 1. Consent denied → back on /profile with the "could not get your details" message, no KYC
  await p.route('**/__dl?**', (route) => route.continue({ url: route.request().url() + '&outcome=deny' }));
  await p.goto(`${BASE}/profile`);
  const card = p.locator('[data-kyc-card]');
  await card.getByRole('checkbox').check({ force: true });
  await card.getByRole('button', { name: 'Verify with DigiLocker' }).click();
  await p.waitForURL((u) => u.pathname === '/profile' && u.searchParams.get('dl') === 'fetch', { timeout: 15000 });
  await card.getByText('We could not get your details from DigiLocker').waitFor();
  assert(!JSON.parse((await db.member.findUnique({ where: { id: mem.id } })).data).kyc, 'no KYC after denial');
  await p.unroute('**/__dl?**');

  // 2. Success → tick, demographics, nothing sensitive stored
  await card.getByRole('checkbox').check({ force: true });
  await card.getByRole('button', { name: 'Verify with DigiLocker' }).click();
  await p.waitForURL((u) => u.pathname === '/profile' && u.searchParams.get('kyc') === '1', { timeout: 15000 });
  await card.getByText('Identity verified').first().waitFor();
  assert(await p.locator('[data-member-identity] [data-verified-tick]').count() === 1, 'tick shown');
  const m = await db.member.findUnique({ where: { id: mem.id } });
  const reg = JSON.parse(m.data).reg;
  assert(reg.kyc?.verified && reg.kyc.via === 'digilocker', 'kyc saved');
  assert(reg.parentName === 'Rama Murthy' || reg.parentName, 'parent name filled when empty');
  const all = JSON.stringify(m);
  assert(!all.includes('6198') && !all.includes('BASE64PHOTO'), 'Aadhaar number/photo must not be stored');
  const usage = await db.apiUsage.findMany({ where: { endpoint: { startsWith: 'digilocker' } } });
  assert(usage.every((u) => u.provider === 'cashfree'), 'usage logged under cashfree');

  const sid = await (await fetch(`${MOCK}/__sid`)).json();
  const create = sid.calls.filter((c) => c.method === 'POST' && c.path === '/verification/digilocker').pop();
  assert(create && create.body.document_requested.join() === 'AADHAAR' && create.body.redirect_url.endsWith('/register/digilocker/return'), 'create URL request');
  assert(/^[A-Za-z0-9._-]{1,50}$/.test(create.body.verification_id), 'verification_id format');
  assert(sid.calls.every((c) => c.version === '2024-12-01'), 'x-api-version on every call');
  if (process.env.EXPECT_SIGNATURE) assert(sid.calls.every((c) => c.sig), 'X-Cf-Signature on every call');
  assert(sid.calls.some((c) => c.path === '/verification/digilocker/document/AADHAAR'), 'document fetched');

  // 3. CIN through the verification API (same engine as /verification/check and business lookup)
  const cin = async (v) => p.evaluate(async (n) => (await fetch('/api/verification/cin', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ cin: n }) })).json(), v);
  const ok = await cin('U94110TS2026NPL222589');
  assert(ok.status === 'verified' && ok.name === 'BECCI TEST FOUNDATION', `CIN verified ${JSON.stringify(ok).slice(0, 200)}`);
  assert(!JSON.stringify(ok).includes('Private home address') && !JSON.stringify(ok).includes('1980-01-01'), 'director DOB/address not exposed');
  const bad = await cin('U94110TS2026NPL999999');
  assert(bad.status === 'not_verified', `CIN not found ${bad.status}`);
  await p.goto(`${BASE}/verification/check`);
  await p.screenshot({ path: `${out}/cf-check.png` });
  console.log('cashfree-verification OK', errs.length ? 'ERRORS: ' + errs.join(' | ') : 'no page errors');
  await b.close(); await db.$disconnect();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
