// CIN + Udyam verification (POST /api/verification/cin|udyam and /verification/check) against scripts/mock-idspay.cjs.
// Server must run with: IDSPAY_BASE_URL=http://127.0.0.1:4599/api/v1 IDSPAY_API_ID=APID4239 IDSPAY_API_KEY=test_key
// IDSPAY_TOKEN_ID=test_token IDSPAY_TIMEOUT_MS=3000. Usage: node scripts/e2e-registration-check.cjs <outdir>
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient();
const BASE = 'http://localhost:3000', MOCK = 'http://127.0.0.1:4599';
const assert = (c, m) => { if (!c) throw new Error(m); };
const mockCalls = async () => (await (await fetch(`${MOCK}/__calls`)).json()).filter((c) => c.service === 'cin' || c.service === 'udyam');
const setMode = (auth) => fetch(`${MOCK}/__mode`, { method: 'POST', body: JSON.stringify({ auth }) });
const LEAKS = ['test_key', 'test_token', 'APID4239', 'owner.test@example.in', '80*****003', 'OBC', 'office@example.in', 'social_category', 'api_key'];
(async () => {
  const out = process.argv[2] || '.';
  await db.verificationHistory.deleteMany({}); await setMode('ok');
  const b = await chromium.launch();
  const anon = await (await b.newContext()).request;
  let r = await anon.post(`${BASE}/api/verification/cin`, { data: { cin: 'U94110TS2026NPL222589' } });
  assert(r.status() === 401, `signed out → 401, got ${r.status()}`);

  const ctx = await b.newContext({ viewport: { width: 1440, height: 960 } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(`${BASE}/sign-in`); await p.fill('#mobile', '9876500013');
  await p.getByRole('button', { name: 'Send code' }).click(); await p.waitForURL('**/verify-otp**');
  await p.getByLabel('Verification code').fill('1234'); await p.getByRole('button', { name: 'Verify and continue' }).click();
  await p.waitForURL((u) => !u.pathname.includes('verify-otp'));
  const me = await db.member.findFirst({ where: { mobile: '9876500013' } });
  const api = (kind, body, headers) => p.request.post(`${BASE}/api/verification/${kind}`, { data: body, headers });
  const check = async (kind, body, httpWant, statusWant, label) => {
    const res = await api(kind, body); const txt = await res.text(); const j = JSON.parse(txt);
    for (const l of LEAKS) assert(!txt.includes(l), `${label}: response leaks ${l}`);
    assert(res.status() === httpWant && j.status === statusWant, `${label}: want ${httpWant}/${statusWant}, got ${res.status()}/${j.status} ${j.message}`);
    console.log(`  ✓ ${label}: ${res.status()} ${j.status}`); return j;
  };

  // Missing / malformed parameters (no provider call)
  await check('cin', {}, 400, 'invalid_input', 'missing parameter');
  await check('cin', { cin: '' }, 400, 'invalid_input', 'empty CIN');
  await check('cin', { cin: 'U9411TS2026NPL222589' }, 400, 'invalid_input', 'invalid CIN format');
  await check('udyam', { udyam: 'UDYAM-TS-2-12345' }, 400, 'invalid_input', 'invalid Udyam format');
  const nonJson = await p.request.post(`${BASE}/api/verification/cin`, { data: 'cin=U94110TS2026NPL222589', headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  assert(nonJson.status() === 415, 'non-JSON → 415');
  assert((await mockCalls()).length === 0, 'invalid input must not call the provider');

  // Valid numbers
  const cin = await check('cin', { cin: 'u94110ts2026npl222589' }, 200, 'verified', 'valid CIN');
  assert(cin.name === 'BHARAT ENTREPRENEURS CHAMBER TEST FOUNDATION' && cin.ref === 'corporate_cin_mock_0001', 'CIN name/ref');
  const labels = cin.fields.map((f) => f[0]);
  for (const l of ['CIN', 'Company name', 'Company status', 'Registration date', 'Company category', 'Company class', 'Registered office address', 'ROC']) assert(labels.includes(l), `CIN field ${l}`);
  assert(!cin.fields.some(([, v]) => v === '-'), 'CIN: "-" values must be dropped');
  const sparse = await check('cin', { cin: 'U12345TS2026PTC123456' }, 200, 'verified', 'valid CIN, sparse record');
  assert(!sparse.fields.some(([k]) => k === 'Registered office address' || k === 'Registration date'), 'only returned fields are shown');
  const ud = await check('udyam', { udyam: 'udyam ap 08 0000093' }, 200, 'verified', 'valid Udyam (normalised)');
  for (const l of ['Udyam Registration Number', 'Enterprise name', 'Organisation type', 'Enterprise type', 'Registration date', 'Business address', 'District', 'State']) assert(ud.fields.some((f) => f[0] === l), `Udyam field ${l}`);

  // Not found / inconclusive / provider error / timeout
  await check('cin', { cin: 'U00000TS2026NPL000000' }, 200, 'not_verified', 'unknown CIN (register has no record)');
  await check('udyam', { udyam: 'UDYAM-TS-02-0000000' }, 200, 'not_verified', 'unknown Udyam');
  await check('cin', { cin: 'U00000TS2026NPL000204' }, 200, 'inconclusive', 'success without a readable record');
  await check('udyam', { udyam: 'UDYAM-TS-02-0000204' }, 200, 'inconclusive', 'Udyam success without a readable record');
  await check('cin', { cin: 'L00000MH2000PLC000500' }, 502, 'provider_error', 'provider 500');
  await check('udyam', { udyam: 'UDYAM-TS-02-0000500' }, 502, 'provider_error', 'Udyam provider 500');
  await check('cin', { cin: 'L00000MH2000PLC000504' }, 504, 'timeout', 'provider timeout');

  // Duplicate prevention: reuse + concurrent
  const before = (await mockCalls()).length;
  const again = await check('cin', { cin: 'U94110TS2026NPL222589' }, 200, 'verified', 'repeat CIN reuses result');
  assert(again.cached === true && (await mockCalls()).length === before, 'repeat check must not call provider');
  await db.verificationHistory.deleteMany({ where: { number: 'UDYAM-AP-08-0000093' } });
  const [c1, c2] = await Promise.all([api('udyam', { udyam: 'UDYAM-AP-08-0000093' }), api('udyam', { udyam: 'UDYAM-AP-08-0000093' })]);
  assert(c1.status() === 200 && c2.status() === 200, 'concurrent ok');
  assert((await mockCalls()).filter((c) => c.n === 'UDYAM-AP-08-0000093').length === 2, 'concurrent identical requests share one provider call (1 earlier + 1 now)');
  console.log('  ✓ concurrent identical requests → one provider call');

  // Invalid credentials
  await setMode('bad');
  await db.verificationHistory.deleteMany({ where: { number: 'U12345TS2026PTC123456' } });
  await check('cin', { cin: 'U12345TS2026PTC123456' }, 502, 'auth_error', 'invalid API credentials');
  await setMode('ok');

  // Credentials travel in the body to the provider, never anywhere else; history holds no sensitive data
  const hist = await db.verificationHistory.findMany({ where: { memberId: me.id } });
  const blob = JSON.stringify(hist);
  for (const l of LEAKS) assert(!blob.includes(l), `history stores ${l}`);
  assert(hist.some((h) => h.status === 'verified' && h.providerRef === 'corporate_cin_mock_0001' && h.name), 'history row for verified CIN');
  assert(hist.some((h) => h.status === 'timeout') && hist.some((h) => h.status === 'auth_error') && hist.some((h) => h.status === 'not_verified'), 'history records errors distinctly');
  console.log(`  ✓ history: ${hist.length} rows, no sensitive data`);

  // UI
  await p.goto(`${BASE}/verification/check`);
  await p.getByRole('tab', { name: 'CIN verification' }).waitFor();
  await p.fill('#cin-number', 'U94110TS2026NPL222589'); await p.getByRole('button', { name: 'Verify CIN' }).click();
  await p.locator('[data-result="verified"]').waitFor();
  await p.getByText('BHARAT ENTREPRENEURS CHAMBER TEST FOUNDATION').first().waitFor();
  await p.screenshot({ path: `${out}/check-cin-1440.png`, fullPage: true });
  await p.getByRole('tab', { name: 'Udyam verification' }).click();
  await p.fill('#udyam-number', 'UDYAM-12'); await p.getByRole('button', { name: 'Verify Udyam' }).click();
  await p.getByText('does not look like a valid Udyam').waitFor();
  await p.fill('#udyam-number', 'UDYAM-TS-02-0000504'); await p.getByRole('button', { name: 'Verify Udyam' }).click();
  await p.getByText('Checking with the register').waitFor();
  await p.locator('[data-result="timeout"]').waitFor({ timeout: 15000 });
  await p.getByText('This is not a verification result').waitFor();
  await p.fill('#udyam-number', 'UDYAM-AP-08-0000093'); await p.getByRole('button', { name: 'Verify Udyam' }).click();
  await p.locator('[data-result="verified"]').nth(1).waitFor();
  await p.screenshot({ path: `${out}/check-udyam-1440.png`, fullPage: true });
  await p.setViewportSize({ width: 390, height: 844 }); await p.reload();
  await p.getByRole('tab', { name: 'Udyam verification' }).click();
  await p.fill('#udyam-number', 'UDYAM-AP-08-0000093'); await p.getByRole('button', { name: 'Verify Udyam' }).click();
  await p.locator('[data-result="verified"]').first().waitFor();
  assert(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)), 'no horizontal overflow at 390');
  await p.screenshot({ path: `${out}/check-udyam-390.png`, fullPage: true });
  console.log('registration-check OK', errs.length ? 'ERRORS: ' + errs.join(' | ') : 'no page errors');
  await b.close(); await db.$disconnect();
})().catch(async (e) => { console.error('FAIL', e.message); await setMode('ok').catch(() => {}); process.exit(1); });
