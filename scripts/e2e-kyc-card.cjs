// "Verify your identity and business" card (My Profile → Membership, and Verification) + the verified tick.
// KYC: DigiLocker "member" flow → back on /profile?kyc=1#kyc, tick next to the name, registered address/state kept.
// KYB: Udyam lookup (mock IDSPay) → data.kyb saved. Passport shows the tick. Uses scripts/mock-idspay.cjs.
// Usage: node scripts/e2e-kyc-card.cjs <outdir>   (signs in as 9876500011, registered by e2e-registration)
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient();
const BASE = 'http://localhost:3000';
const MOBILE = process.env.DL_MOBILE || '9876500011';
const assert = (c, m) => { if (!c) throw new Error(m); };
(async () => {
  const out = process.argv[2] || '.';
  await db.apiUsage.deleteMany({ where: { endpoint: { startsWith: 'digilocker' } } });
  const mem = await db.member.findUnique({ where: { mobile: MOBILE } });
  const d0 = JSON.parse(mem.data); delete d0.kyc; delete d0.kyb; d0.reg = d0.reg || {}; delete d0.reg.kyc;
  d0.reg.state = 'Andhra Pradesh'; d0.reg.district = 'Krishna'; d0.reg.address1 = '12 Market Road'; delete d0.reg.parentName;
  await db.member.update({ where: { id: mem.id }, data: { data: JSON.stringify(d0) } });
  await db.verificationHistory.deleteMany({ where: { memberId: mem.id } }); // per-member daily limit on repeat runs
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 960 } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(`${BASE}/sign-in`); await p.fill('#mobile', MOBILE); await p.getByRole('button', { name: /code/i }).first().click();
  await p.waitForURL('**/verify-otp**'); await p.getByLabel('Verification code').fill('1234'); await p.getByRole('button', { name: /Verify/ }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/verify-otp'));

  // Profile: card shown, no tick yet, KYC tab first
  await p.goto(`${BASE}/profile`);
  const card = p.locator('[data-kyc-card]');
  await card.waitFor();
  assert(await card.getAttribute('data-kyc') === 'todo', 'KYC todo');
  assert(await p.locator('[data-member-identity] [data-verified-tick]').count() === 0, 'no tick before KYC');
  assert(await card.getByRole('tab', { name: /^Identity/ }).getAttribute('aria-selected') === 'true', 'KYC tab selected first');
  await card.getByText('After you verify, your name shows like this').waitFor();
  await p.screenshot({ path: `${out}/kyc-profile-todo.png`, fullPage: true });
  // Toggle to KYB and back
  await card.getByRole('tab', { name: /^Business/ }).click();
  await card.locator('[data-kyc-panel="kyb"]').waitFor();
  await card.getByRole('tab', { name: /^Identity/ }).click();
  // Consent is required (browser validation keeps the page)
  await card.getByRole('button', { name: 'Verify with DigiLocker' }).click();
  assert(new URL(p.url()).pathname === '/profile', 'no consent stays');
  await card.getByRole('checkbox').check({ force: true });
  await card.getByRole('button', { name: 'Verify with DigiLocker' }).click();
  await p.waitForURL((u) => u.pathname === '/profile' && u.searchParams.get('kyc') === '1', { timeout: 15000 });
  await card.getByText('Identity verified').first().waitFor();
  assert(await p.locator('[data-member-identity] [data-verified-tick]').count() === 1, 'tick next to the name');
  assert(await card.getAttribute('data-kyc') === 'done', 'KYC done');
  const m1 = await db.member.findUnique({ where: { mobile: MOBILE } });
  const r1 = JSON.parse(m1.data).reg;
  assert(r1.kyc?.verified && r1.kyc.via === 'digilocker', 'kyc saved');
  assert(r1.state === 'Andhra Pradesh' && r1.district === 'Krishna' && r1.address1 === '12 Market Road', `registered address kept ${r1.state}/${r1.district}/${r1.address1}`);
  assert(r1.parentName === 'Rama Murthy', 'empty field filled');
  assert(!JSON.stringify(m1).includes('6198') && !JSON.stringify(m1).includes('BASE64PHOTO'), 'no Aadhaar number/photo stored');
  assert(!(await ctx.cookies()).some((c) => c.name === 'becci_kyc_back'), 'back cookie cleared');
  await p.screenshot({ path: `${out}/kyc-profile-kyc-done.png`, fullPage: true });

  // KYB: wrong number → message; right number → verified
  await card.getByRole('tab', { name: /^Business/ }).click();
  await card.locator('#kyb-udyam').fill('UDYAM-TS-02-0000999');
  await card.getByRole('button', { name: 'Verify Udyam' }).click();
  await card.getByText('Udyam not verified').waitFor({ timeout: 15000 });
  await card.locator('#kyb-udyam').fill('udyam-ap-08-0000093');
  await card.getByRole('button', { name: 'Verify Udyam' }).click();
  await card.locator('[data-kyb-result="verified"]').waitFor({ timeout: 15000 });
  await card.getByText(/GOWRI TEST WORKS/).waitFor();
  await card.getByText('2 of 2 done').waitFor();
  const m2 = await db.member.findUnique({ where: { mobile: MOBILE } });
  const kyb = JSON.parse(m2.data).kyb;
  assert(kyb?.verified && kyb.via === 'udyam' && kyb.number === 'UDYAM-AP-08-0000093', 'kyb saved');
  await p.screenshot({ path: `${out}/kyc-profile-both.png`, fullPage: true });

  // Verification page: card, complete
  await p.goto(`${BASE}/verification`);
  await p.locator('[data-kyc-card]').getByText('Identity and business verified').waitFor();
  assert(!(await p.content()).includes('Identity and professional credentials cannot be verified yet'), 'outdated bullet removed');
  await p.screenshot({ path: `${out}/kyc-verification.png`, fullPage: true });

  // Passport: verified tick
  const pp = await db.passport.findUnique({ where: { memberId: m2.id } });
  if (pp) {
    await p.goto(`${BASE}/p/${pp.slug}`);
    const n = await p.locator('h1 [data-verified-tick]').count();
    assert(n === 1, 'tick on the Passport');
    await p.screenshot({ path: `${out}/kyc-passport.png` });
  } else console.log('(no Passport for this member; Passport tick not checked)');

  // Mobile 390
  const mp = await (await b.newContext({ viewport: { width: 390, height: 844 }, storageState: await ctx.storageState() })).newPage();
  mp.on('pageerror', (e) => errs.push(e.message));
  await mp.goto(`${BASE}/profile#kyc`);
  await mp.locator('[data-kyc-card]').waitFor();
  const ov = await mp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert(ov <= 0, `no horizontal scroll at 390 (${ov})`);
  await mp.locator('[data-kyc-card]').screenshot({ path: `${out}/kyc-card-390.png` });

  // Return URL without a session fails safely
  await p.goto(`${BASE}/kyc/digilocker`);
  await p.waitForURL((u) => u.pathname === '/profile' && u.searchParams.get('dl') === 'missing');
  console.log('kyc-card OK', errs.length ? 'ERRORS: ' + errs.join(' | ') : 'no page errors');
  await b.close(); await db.$disconnect();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
