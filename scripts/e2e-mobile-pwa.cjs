// Mobile Experience & PWA — Phase 4 end-to-end test at 390x844 (Android) and 1440x1024.
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const B = 'http://localhost:3000';
const ok = (c, m) => { if (!c) throw new Error(m); };

(async () => {
  if (process.env.APP_ENV === 'production') throw new Error('refusing to run against production');
  const out = process.argv[2] || '.';
  const db = new PrismaClient();
  await db.otp.deleteMany({ where: { mobile: { in: ['9876500011', '9999999999'] } } });

  const b = await chromium.launch();
  const reqCtx = await b.newContext();

  // 1. Manifest & Service Worker & /offline
  const manRes = await reqCtx.request.get(`${B}/manifest.webmanifest`);
  ok(manRes.status() === 200, 'manifest status ' + manRes.status());
  const man = await manRes.json();
  ok(man.display === 'standalone' && man.theme_color === '#FFFFFF' && man.background_color === '#F7F5EF', 'manifest values mismatch');

  const swRes = await reqCtx.request.get(`${B}/sw.js`);
  ok(swRes.status() === 200, 'sw.js status ' + swRes.status());
  const swText = await swRes.text();
  ok(swText.includes('"/api/"') && swText.includes('"/dashboard"') && swText.includes('"/p/"'), 'sw.js missing privacy exclusions');

  const offPage = await reqCtx.newPage();
  await offPage.setViewportSize({ width: 390, height: 844 });
  await offPage.goto(`${B}/offline`);
  await offPage.getByText("You're currently offline").waitFor();
  await offPage.screenshot({ path: `${out}/pwa-offline-mobile.png`, fullPage: true });
  console.log('manifest, sw.js & /offline OK');

  const signIn = async (mobile, vp, expectUrl = '**/dashboard') => {
    const ctx = await b.newContext({ viewport: vp }); const p = await ctx.newPage(); global.__p = p;
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(`${B}/sign-in`); await p.waitForLoadState('networkidle'); await p.fill('#mobile', mobile);
    await p.getByRole('button', { name: 'Send code' }).click(); await p.waitForURL('**/verify-otp**');
    await p.getByLabel('Verification code').fill('1234'); await p.getByRole('button', { name: 'Verify and continue' }).click();
    await p.waitForURL(/admin$/.test(expectUrl) ? '**/admin/sign-in' : expectUrl); if (/admin$/.test(expectUrl)) { await p.fill('#totp', '000000'); await p.getByRole('button', { name: 'Verify and sign in' }).click(); await p.waitForURL(expectUrl); }; return { ctx, p, errs };
  };

  // 2. Member Mobile Navigation, Quick Actions, Notifications, Push Setup
  const mob = await signIn('9876500011', { width: 390, height: 844 });
  global.__p = mob.p;
  let sw = await mob.p.evaluate(() => document.documentElement.scrollWidth);
  ok(sw <= 390, `dashboard mobile horizontal scroll ${sw}`);
  await mob.p.screenshot({ path: `${out}/pwa-dashboard-mobile.png`, fullPage: true });

  await mob.p.getByRole('button', { name: 'Quick actions' }).click();
  await mob.p.getByRole('dialog', { name: 'Quick actions' }).waitFor();
  await mob.p.screenshot({ path: `${out}/pwa-quick-actions-mobile.png`, fullPage: true });
  await mob.p.getByRole('link', { name: 'Notification centre' }).click();
  await mob.p.waitForURL('**/notifications');
  await mob.p.getByRole('link', { name: 'Unread', exact: true }).waitFor();
  await mob.p.screenshot({ path: `${out}/pwa-notifications-mobile.png`, fullPage: true });

  await mob.p.getByRole('link', { name: 'Notification preferences' }).click();
  await mob.p.waitForURL('**/settings/communication');
  await mob.p.getByText('Device & push alerts').waitFor();
  await mob.p.getByText('Enquiries & buyer responses').click();
  await mob.p.getByText('Preference saved').waitFor();
  sw = await mob.p.evaluate(() => document.documentElement.scrollWidth);
  ok(sw <= 390, `communication mobile horizontal scroll ${sw}`);
  await mob.p.screenshot({ path: `${out}/pwa-push-settings-mobile.png`, fullPage: true });
  console.log('mobile nav, quick actions, notifications & push prefs OK');

  // 3. Admin mobile menu drawer
  const adm = await signIn('9999999999', { width: 390, height: 844 }, '**/admin');
  await adm.p.getByRole('button', { name: 'Open admin menu' }).click();
  await adm.p.getByRole('dialog', { name: 'Admin menu' }).waitFor();
  await adm.p.screenshot({ path: `${out}/pwa-admin-menu-mobile.png`, fullPage: true });
  console.log('admin mobile drawer OK');

  // 4. Desktop check
  const desk = await signIn('9876500011', { width: 1440, height: 1024 });
  await desk.p.goto(`${B}/notifications`);
  await desk.p.getByRole('link', { name: 'Notification preferences' }).waitFor();
  console.log('desktop OK', [...mob.errs, ...adm.errs, ...desk.errs].length ? 'ERRORS: ' + [...mob.errs, ...adm.errs, ...desk.errs].join(' | ') : 'no page errors');

  await b.close(); await db.$disconnect();
})().catch(async e => {
  console.error('FAIL', e.message);
  try { await global.__p?.screenshot({ path: (process.argv[2] || '.') + '/FAIL-pwa.png', fullPage: true }); } catch {}
  process.exit(1);
});
