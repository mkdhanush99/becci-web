// BECCI Opportunity Engine — Phase 2 end-to-end test at 1440px and 390px.
// Needs admin 9999999999 (seeded) and member 9876500011.
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const B = 'http://localhost:3000';
const ok = (c, m) => { if (!c) throw new Error(m); };

(async () => {
  if (process.env.APP_ENV === 'production') throw new Error('refusing to run against production');
  const out = process.argv[2] || '.';
  const db = new PrismaClient();
  await db.post.deleteMany({ where: { kind: 'OPPORTUNITY', title: 'TSIDC Industrial Shed Allotment' } });
  await db.otp.deleteMany({ where: { mobile: { in: ['9999999999', '9876500011'] } } });

  const b = await chromium.launch();
  const signIn = async (mobile, vp, expectUrl = '**/dashboard') => {
    const ctx = await b.newContext({ viewport: vp }); const p = await ctx.newPage();
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(`${B}/sign-in`); await p.fill('#mobile', mobile);
    await p.getByRole('button', { name: 'Send code' }).click(); await p.waitForURL('**/verify-otp**');
    await p.getByLabel('Verification code').fill('1234'); await p.getByRole('button', { name: 'Verify and continue' }).click();
    await p.waitForURL(/admin$/.test(expectUrl) ? '**/admin/sign-in' : expectUrl); if (/admin$/.test(expectUrl)) { await p.fill('#totp', '000000'); await p.getByRole('button', { name: 'Verify and sign in' }).click(); await p.waitForURL(expectUrl); }; return { ctx, p, errs };
  };

  // 1. Admin creates and publishes an opportunity
  const adm = await signIn('9999999999', { width: 1440, height: 1024 }, '**/admin');
  await adm.p.goto(`${B}/admin/opportunities/new`);
  await adm.p.fill('input[name="title"]', 'TSIDC Industrial Shed Allotment');
  await adm.p.selectOption('select[name="category"]', 'tender');
  await adm.p.selectOption('select[name="status"]', 'published');
  await adm.p.fill('input[name="provider"]', 'TSIIC Telangana');
  const due = new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10); // always ahead, so the listing stays open
  await adm.p.getByPlaceholder('DD/MM/YYYY').fill(due.split('-').reverse().join('/'));
  ok(await adm.p.locator('input[name="deadline"]').inputValue() === due, 'deadline not taken from the typed date');
  await adm.p.fill('input[name="summary"]', 'Industrial plot allotment for MSMEs in Telangana.');
  await adm.p.fill('textarea[name="eligibility"]', 'Udyam registered\nTelangana unit');
  await adm.p.fill('input[name="link"]', 'https://tsiic.telangana.gov.in');
  await adm.p.getByRole('button', { name: 'Create opportunity' }).click();
  await adm.p.waitForURL('**/admin/opportunities');
  await adm.p.getByText('TSIDC Industrial Shed Allotment').waitFor();
  await adm.p.screenshot({ path: `${out}/admin-opportunities-desktop.png`, fullPage: true });
  console.log('admin opportunity create & publish OK');

  // 2. Member discovers, filters, saves, views detail, checks activity
  const mem = await signIn('9876500011', { width: 1440, height: 1024 });
  global.__p = mem.p;
  await mem.p.getByRole('navigation', { name: 'Member' }).first().getByRole('button', { name: 'Community', exact: true }).click(); // Community starts collapsed
  await mem.p.getByRole('link', { name: 'BECCI opportunities', exact: true }).first().click();
  await mem.p.waitForURL('**/opportunities');
  await mem.p.getByText('TSIDC Industrial Shed Allotment').waitFor();
  await mem.p.screenshot({ path: `${out}/opportunities-desktop.png`, fullPage: true });

  // Filter by tender
  await mem.p.selectOption('#opp-cat', 'tender');
  await mem.p.getByText('TSIDC Industrial Shed Allotment').waitFor();
  await mem.p.selectOption('#opp-cat', '');

  // Save & detail
  await mem.p.getByRole('button', { name: 'Save' }).first().click();
  await mem.p.getByRole('button', { name: 'Saved' }).first().waitFor();
  await mem.p.getByRole('link', { name: 'TSIDC Industrial Shed Allotment' }).click();
  await mem.p.waitForURL('**/opportunities/**');
  await mem.p.getByText('Eligibility information').waitFor();
  await mem.p.getByRole('link', { name: /Apply on official portal/ }).waitFor();
  await mem.p.screenshot({ path: `${out}/opportunity-detail-desktop.png`, fullPage: true });

  // Check activity tab
  await mem.p.goto(`${B}/opportunities?tab=activity`);
  await mem.p.getByText('Recent opportunity activity').waitFor();
  console.log('member discovery, filter, save, detail & activity OK');

  // Non-admin blocked from /admin/opportunities
  await mem.p.goto(`${B}/admin/opportunities`);
  ok(!mem.p.url().includes('/admin/opportunities'), 'non-admin accessed /admin/opportunities');
  console.log('admin auth guard OK');

  // Mobile 390px check
  const mob = await signIn('9876500011', { width: 390, height: 844 });
  await mob.p.goto(`${B}/opportunities`); await mob.p.waitForLoadState('networkidle');
  const sw = await mob.p.evaluate(() => document.documentElement.scrollWidth);
  ok(sw <= 390, `opportunities mobile horizontal scroll ${sw}`);
  await mob.p.screenshot({ path: `${out}/opportunities-mobile.png`, fullPage: true });

  console.log('mobile OK', [...adm.errs, ...mem.errs, ...mob.errs].length ? 'ERRORS: ' + [...adm.errs, ...mem.errs, ...mob.errs].join(' | ') : 'no page errors');
  await b.close(); await db.$disconnect();
})().catch(async e => {
  console.error('FAIL', e.message);
  try { await global.__p?.screenshot({ path: (process.argv[2] || '.') + '/FAIL-opp.png', fullPage: true }); } catch {}
  process.exit(1);
});
