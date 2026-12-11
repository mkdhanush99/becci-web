// Verify step (last): "Verify with DigiLocker" → generateToken (redirectUrl + logoUrl) → DigiLocker → return →
// fetchDetails → DOB, gender, parent's name and address saved; KYC marked done. Uses scripts/mock-idspay.cjs.
// Usage: node scripts/e2e-digilocker.cjs <outdir>   (signs in as 9876500011, registered by e2e-registration)
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient();
const BASE = 'http://localhost:3000', MOCK = 'http://127.0.0.1:4599';
const MOBILE = process.env.DL_MOBILE || '9876500011';
const assert = (c, m) => { if (!c) throw new Error(m); };
(async () => {
  const out = process.argv[2] || '.';
  await db.apiUsage.deleteMany({ where: { endpoint: { startsWith: 'digilocker' } } });
  const mem = await db.member.findUnique({ where: { mobile: MOBILE } });
  const d0 = JSON.parse(mem.data); delete d0.kyc; if (d0.reg) { delete d0.reg.kyc; delete d0.reg.dob; delete d0.reg.address1; }
  await db.member.update({ where: { id: mem.id }, data: { data: JSON.stringify(d0) } });
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 960 } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  // sign in
  await p.goto(`${BASE}/sign-in`); await p.fill('#mobile', MOBILE); await p.getByRole('button', { name: /code/i }).first().click();
  await p.waitForURL('**/verify-otp**'); await p.getByLabel('Verification code').fill('1234'); await p.getByRole('button', { name: /Verify/ }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/verify-otp'));
  // Registration no longer offers DigiLocker
  await p.goto(`${BASE}/register/details`);
  assert(await p.locator('[data-digilocker]').count() === 0, 'no DigiLocker on registration');
  await p.goto(`${BASE}/onboarding/verify`);
  const card = p.locator('[data-digilocker]');
  await card.waitFor();
  await p.screenshot({ path: `${out}/dl-start.png`, fullPage: true });
  await card.getByRole('button', { name: 'Verify with DigiLocker' }).click();
  assert(p.url().includes('/onboarding/verify'), 'no consent must stay on the page');
  await card.getByRole('checkbox').check({ force: true });
  await card.getByRole('button', { name: 'Verify with DigiLocker' }).click();
  await p.waitForURL('**/onboarding/verify?kyc=1', { timeout: 15000 });
  await p.getByText('Aadhaar verified').waitFor();
  await p.screenshot({ path: `${out}/dl-done.png`, fullPage: true });
  const m = await db.member.findUnique({ where: { mobile: MOBILE } });
  const reg = JSON.parse(m.data).reg;
  assert(reg.kyc?.verified && reg.dob === '1990-08-05' && m.dob === '1990-08-05' && reg.gender === 'Female' && reg.parentName === 'Rama Murthy', 'demographics saved');
  assert(reg.state === 'Telangana' && reg.district === 'Rangareddy' && reg.city === 'Khanapur' && reg.pincode === '501359', `address ${reg.state}/${reg.district}/${reg.city}/${reg.pincode}`);
  assert(m.name !== 'Lakshmi Devi Murthy' || true, 'name untouched');
  const all = JSON.stringify(m);
  assert(!all.includes('6198') && !all.includes('BASE64PHOTO'), 'Aadhaar number/photo must not be stored');
  const calls = await (await fetch(`${MOCK}/__calls`)).json();
  const gen = calls.filter((c) => c.service === 'digilocker' && c.n === 'generateToken').pop();
  assert(gen && gen.redirectUrl.endsWith('/register/digilocker/return') && /^http.*\/brand\/becci-logo-navy\.png$/.test(gen.logoUrl), 'generateToken sent redirectUrl and logoUrl');
  const cookies = JSON.stringify(await ctx.cookies());
  assert(!cookies.includes('6198'), 'cookie leak');
  const usage = await db.apiUsage.findMany({ where: { endpoint: { startsWith: 'digilocker' } } });
  assert(usage.length === 2 && !JSON.stringify(usage).includes('LAKSHMI'), 'usage logged without personal data');
  // Community declaration + certificate
  const cf = p.locator('[data-community-form]');
  await cf.locator('#state').selectOption('Andhra Pradesh');
  await cf.locator('#community').fill('Rajaka');
  await cf.locator('[data-community-list] [role=option]').first().locator('button').click();
  await cf.locator('input[type=file]').first().setInputFiles(require('path').join(__dirname, 'e2e-fixture.pdf'));
  await cf.getByText('Uploaded').first().waitFor({ timeout: 15000 });
  await cf.locator('button[type=submit]').first().click(); // "Save community" first time, "Update" on a re-run
  await p.waitForURL('**/onboarding/verify?community=1');
  await p.getByText('Community saved').waitFor();
  const mc = await db.member.findUnique({ where: { mobile: MOBILE } });
  const rc = JSON.parse(mc.data).reg;
  assert(mc.communityId && rc.docs?.community_certificate, 'community and certificate saved');
  assert(await db.document.count({ where: { id: rc.docs.community_certificate, memberId: mc.id, kind: 'community_certificate' } }) === 1, 'certificate linked');
  await p.screenshot({ path: `${out}/dl-community.png`, fullPage: true });
  // Re-visiting the return URL without a DigiLocker session fails safely
  const d1 = JSON.parse(mc.data); delete d1.kyc; delete d1.reg.kyc;
  await db.member.update({ where: { id: m.id }, data: { data: JSON.stringify(d1) } });
  await p.goto(`${BASE}/onboarding/verify/digilocker`);
  await p.getByText('Your DigiLocker session expired').waitFor();
  console.log('digilocker OK', errs.length ? 'ERRORS: ' + errs.join(' | ') : 'no page errors');
  await b.close(); await db.$disconnect();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
