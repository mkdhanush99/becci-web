// Startup, Innovation & Manufacturing Hub — Phase 3 end-to-end test at 1440px and 390px.
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const B = 'http://localhost:3000';
const ok = (c, m) => { if (!c) throw new Error(m); };

(async () => {
  if (process.env.APP_ENV === 'production') throw new Error('refusing to run against production');
  const out = process.argv[2] || '.';
  const db = new PrismaClient();
  const m1 = await db.member.findUnique({ where: { mobile: '9876500011' } });
  ok(m1, 'missing test member 9876500011');
  const d = JSON.parse(m1.data || '{}');
  if (d.bdp) { delete d.bdp.programmeApplications; delete d.bdp.mentorshipRequests; }
  await db.member.update({ where: { id: m1.id }, data: { data: JSON.stringify(d) } });
  await db.otp.deleteMany({ where: { mobile: '9876500011' } });

  const b = await chromium.launch();
  const signIn = async (mobile, vp) => {
    const ctx = await b.newContext({ viewport: vp }); const p = await ctx.newPage();
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(`${B}/sign-in`); await p.fill('#mobile', mobile);
    await p.getByRole('button', { name: 'Send code' }).click(); await p.waitForURL('**/verify-otp**');
    await p.getByLabel('Verification code').fill('1234'); await p.getByRole('button', { name: 'Verify and continue' }).click();
    await p.waitForURL('**/dashboard'); return { ctx, p, errs };
  };

  const u = await signIn('9876500011', { width: 1440, height: 1024 });
  global.__p = u.p;
  await u.p.getByRole('navigation', { name: 'Member' }).first().getByRole('button', { name: 'Community', exact: true }).click(); // Community starts collapsed
  await u.p.getByRole('link', { name: 'Innovation hub', exact: true }).first().click();
  await u.p.waitForURL('**/innovation-hub');
  await u.p.getByText('[Sample] Deccan Millet & Nutrition Unit').waitFor();
  await u.p.screenshot({ path: `${out}/innovation-hub-desktop.png`, fullPage: true });

  // Showcase detail
  await u.p.getByRole('link', { name: 'Open showcase →' }).first().click();
  await u.p.waitForURL('**/innovation-hub/startups/**');
  await u.p.goto(`${B}/innovation-hub?tab=programmes`);
  await u.p.getByRole('button', { name: 'Apply to programme' }).first().click();
  await u.p.getByRole('dialog').locator('textarea').fill('Scaling millet snacks across Telangana');
  await u.p.getByRole('button', { name: 'Submit application' }).click();
  await u.p.getByText('Application recorded', { exact: true }).waitFor();

  await u.p.getByRole('tab', { name: /Mentors/ }).click();
  await u.p.getByRole('button', { name: 'Request mentorship' }).first().click();
  await u.p.getByRole('dialog').locator('textarea').fill('Need FSSAI packaging and shelf-life guidance');
  await u.p.getByRole('button', { name: 'Send request' }).click();
  await u.p.getByText('Intro requested').waitFor();

  await u.p.getByRole('tab', { name: /Investors/ }).click();
  await u.p.getByText('[Sample] Early-Stage Impact & Micro-VC Fund').waitFor();
  console.log('innovation hub desktop OK');

  // Mobile 390px check
  const mob = await signIn('9876500011', { width: 390, height: 844 });
  await mob.p.goto(`${B}/innovation-hub`); await mob.p.waitForLoadState('networkidle');
  const sw = await mob.p.evaluate(() => document.documentElement.scrollWidth);
  ok(sw <= 390, `innovation hub mobile horizontal scroll ${sw}`);
  await mob.p.screenshot({ path: `${out}/innovation-hub-mobile.png`, fullPage: true });

  console.log('mobile OK', [...u.errs, ...mob.errs].length ? 'ERRORS: ' + [...u.errs, ...mob.errs].join(' | ') : 'no page errors');
  await b.close(); await db.$disconnect();
})().catch(async e => {
  console.error('FAIL', e.message.split('\n')[0]);
  try { await global.__p?.screenshot({ path: (process.argv[2] || '.') + '/FAIL-hub.png', fullPage: true }); } catch {}
  process.exit(1);
});
