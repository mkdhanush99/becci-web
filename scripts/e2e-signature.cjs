// Signature Features E2E: Passport vCard + Privacy Centre + BECCI Business Growth Tracker (/referrals + /admin/referrals).
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const B = 'http://localhost:3000';
const ok = (c, m) => { if (!c) throw new Error(m); };

(async () => {
  if (process.env.APP_ENV === 'production') throw new Error('refusing to run against production');
  const out = process.argv[2] || '.';
  const db = new PrismaClient();
  const m1 = await db.member.findUnique({ where: { mobile: '9876500011' } });
  const m2 = await db.member.findUnique({ where: { mobile: '9876500013' } });
  ok(m1 && m2, 'missing test members 9876500011/13');

  await db.referral.deleteMany({ where: { OR: [{ fromId: m1.id, toId: m2.id }, { fromId: m2.id, toId: m1.id }] } });
  await db.otp.deleteMany({ where: { mobile: { in: ['9876500011', '9876500013', '9999999999'] } } });

  const b = await chromium.launch();
  const signIn = async (mobile, vp, expectUrl = '**/dashboard') => {
    const ctx = await b.newContext({ viewport: vp }); const p = await ctx.newPage(); global.__p = p;
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(`${B}/sign-in`); await p.waitForLoadState('networkidle'); await p.fill('#mobile', mobile);
    await p.getByRole('button', { name: 'Send code' }).click(); await p.waitForURL('**/verify-otp**');
    await p.getByLabel('Verification code').fill('1234'); await p.getByRole('button', { name: 'Verify and continue' }).click();
    await p.waitForURL(/admin$/.test(expectUrl) ? '**/admin/sign-in' : expectUrl); if (/admin$/.test(expectUrl)) { await p.fill('#totp', '000000'); await p.getByRole('button', { name: 'Verify and sign in' }).click(); await p.waitForURL(expectUrl); }; return { ctx, p, errs };
  };

  // 1. Privacy Centre & vCard
  const u1 = await signIn('9876500011', { width: 1440, height: 1024 });
  await u1.p.goto(`${B}/settings/privacy/sections`);
  await u1.p.getByText('Passport sections').first().waitFor();
  const vcfLink = await u1.p.locator('a[href*="/vcard"]').getAttribute('href');
  const vcfRes = await u1.ctx.request.get(`${B}${vcfLink}`);
  ok(vcfRes.status() === 200, 'vcard status ' + vcfRes.status());
  const vcfText = await vcfRes.text();
  ok(vcfText.includes('BEGIN:VCARD') && vcfText.includes(`FN:${m1.name}`) && !vcfText.includes(m1.mobile), 'vcard privacy check failed');
  console.log('privacy centre & vCard OK');

  // 2. Referral creation (m1 -> m2)
  await u1.p.goto(`${B}/referrals`);
  await u1.p.getByRole('button', { name: 'Give a referral' }).click();
  await u1.p.selectOption('#ref-peer', m2.id);
  await u1.p.fill('#ref-prospect', 'Deccan Traders');
  await u1.p.fill('#ref-est', '75000');
  await u1.p.fill('#ref-details', 'Looking for monthly spice bulk supply.');
  await u1.p.getByRole('button', { name: 'Submit referral' }).click();
  await u1.p.getByText('Deccan Traders').waitFor();
  await u1.p.screenshot({ path: `${out}/referrals-given-desktop.png`, fullPage: true });
  console.log('referral create OK');

  // 3. Receiver advances lifecycle: SUBMITTED -> ACKNOWLEDGED -> WON
  const u2 = await signIn('9876500013', { width: 1440, height: 1024 });
  await u2.p.goto(`${B}/referrals`);
  await u2.p.getByText('Deccan Traders').waitFor();
  await u2.p.getByRole('button', { name: 'Update stage' }).first().click();
  await u2.p.getByRole('button', { name: 'Save update' }).click();
  await u2.p.getByText('Acknowledged').first().waitFor();

  await u2.p.getByRole('button', { name: 'Update stage' }).first().click();
  await u2.p.selectOption('#adv-status', 'WON');
  await u2.p.fill('#adv-conf', '82000');
  await u2.p.fill('#adv-ord', '2');
  await u2.p.getByRole('button', { name: 'Save update' }).click();
  await u2.p.getByText('Closed ₹82,000').waitFor();
  console.log('referral lifecycle & closure OK');

  // 4. Admin verifies closure
  const adm = await signIn('9999999999', { width: 1440, height: 1024 }, '**/admin');
  await adm.p.goto(`${B}/admin/referrals`);
  await adm.p.getByText('Deccan Traders').waitFor();
  await adm.p.getByRole('button', { name: 'Verify closure' }).first().click();
  await adm.p.getByRole('button', { name: 'Unverify' }).first().waitFor();
  await adm.p.screenshot({ path: `${out}/admin-referrals-desktop.png`, fullPage: true });
  console.log('admin referral verification OK');

  // 5. Mobile 390px check
  const mob = await signIn('9876500011', { width: 390, height: 844 });
  await mob.p.goto(`${B}/referrals`); await mob.p.waitForLoadState('networkidle');
  const sw = await mob.p.evaluate(() => document.documentElement.scrollWidth);
  ok(sw <= 390, `referrals mobile horizontal scroll ${sw}`);
  await mob.p.screenshot({ path: `${out}/referrals-mobile.png`, fullPage: true });
  console.log('mobile OK', [...u1.errs, ...u2.errs, ...adm.errs, ...mob.errs].length ? 'ERRORS: ' + [...u1.errs, ...u2.errs, ...adm.errs, ...mob.errs].join(' | ') : 'no page errors');

  await b.close(); await db.$disconnect();
})().catch(async e => {
  console.error('FAIL', e.message.split('\n')[0]);
  try { await global.__p?.screenshot({ path: (process.argv[2] || '.') + '/FAIL-sig.png', fullPage: true }); } catch {}
  process.exit(1);
});
