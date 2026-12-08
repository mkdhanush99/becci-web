// Registration "Continue with DigiLocker": generateToken (redirectUrl + logoUrl) → DigiLocker page → return →
// fetchDetails → form pre-filled. Uses scripts/mock-idspay.cjs (server env as in e2e-registration-check.cjs).
// Usage: node scripts/e2e-digilocker.cjs <outdir>
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient();
const BASE = 'http://localhost:3000', MOCK = 'http://127.0.0.1:4599';
const assert = (c, m) => { if (!c) throw new Error(m); };
(async () => {
  const out = process.argv[2] || '.';
  await db.apiUsage.deleteMany({ where: { endpoint: { startsWith: 'digilocker' } } });
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 960 } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(`${BASE}/register/details`);
  await p.evaluate(() => localStorage.clear()); await p.reload();
  const card = p.locator('[data-digilocker]');
  await card.waitFor();
  await p.screenshot({ path: `${out}/dl-start.png`, fullPage: true });
  // Consent is required
  await card.getByRole('button', { name: 'Continue with DigiLocker' }).click();
  assert(p.url().includes('/register/details'), 'no consent must stay on the form');
  await card.getByRole('checkbox').check({ force: true });
  await card.getByRole('button', { name: 'Continue with DigiLocker' }).click();
  await p.waitForURL('**/register/details?from=digilocker**', { timeout: 15000 }).catch(() => {});
  await p.getByText('Filled from DigiLocker').waitFor();
  const val = (id) => p.locator(`#${id}`).inputValue();
  assert(await val('firstName') === 'Lakshmi Devi' && await val('lastName') === 'Murthy', `name ${await val('firstName')} ${await val('lastName')}`);
  assert(await val('parentName') === 'Rama Murthy', 'parent');
  assert(await val('dob') === '1990-08-05', 'dob');
  assert(await val('gender') === 'Female', 'gender');
  assert(!p.url().includes('from='), 'query removed after prefill');
  // Step 3 (address): state, district (Aadhaar "K.v. Rangareddy" → "Rangareddy"), city and PIN
  await p.getByRole('button', { name: 'Continue' }).click(); await p.fill('#mobile', '9876500077'); await p.fill('#email', 'dl.test@example.in');
  await p.getByRole('button', { name: 'Continue' }).click();
  await p.locator('#state').waitFor();
  assert(await val('state') === 'Telangana' && await val('district') === 'Rangareddy' && await val('city') === 'Khanapur' && await val('pincode') === '501359',
    `address ${await val('state')} / ${await val('district')} / ${await val('city')} / ${await val('pincode')}`);
  await p.screenshot({ path: `${out}/dl-prefilled.png`, fullPage: true });
  const calls = await (await fetch(`${MOCK}/__calls`)).json();
  const gen = calls.find((c) => c.service === 'digilocker' && c.n === 'generateToken');
  assert(gen && gen.redirectUrl.endsWith('/register/digilocker/return') && /^http.*\/brand\/becci-logo-navy\.png$/.test(gen.logoUrl), 'generateToken sent redirectUrl and logoUrl');
  assert(calls.filter((c) => c.n === 'fetchDetails').length === 1, 'fetchDetails called once');
  // No Aadhaar data persisted anywhere we can see
  const ls = await p.evaluate(() => JSON.stringify(localStorage));
  assert(!ls.includes('6198') && !ls.includes('BASE64PHOTO'), 'Aadhaar number/photo must not reach the browser');
  const cookies = JSON.stringify(await ctx.cookies());
  assert(!cookies.includes('6198'), 'cookie leak');
  const usage = await db.apiUsage.findMany({ where: { endpoint: { startsWith: 'digilocker' } } });
  assert(usage.length === 2 && !JSON.stringify(usage).includes('LAKSHMI'), 'usage logged without personal data');
  // Re-visiting the return URL without a session fails safely
  await p.goto(`${BASE}/register/digilocker/return`);
  await p.getByText('Your DigiLocker session expired').waitFor();
  console.log('digilocker OK', errs.length ? 'ERRORS: ' + errs.join(' | ') : 'no page errors');
  await b.close(); await db.$disconnect();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
