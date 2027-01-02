// Financial Services → BECCI's IndiaSales storefront (members apply as customers).
// Needs scripts/mock-gromo.cjs on 4598 and the app started with
// GROMO_STAGING_STOREFRONT_URL=http://127.0.0.1:4598/AG01/AG01 (plus the other GROMO_STAGING_* pointing at the mock).
// Usage: node scripts/e2e-gromo.cjs <outdir>   (signs in as 9876500013)
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient();
const BASE = 'http://localhost:3000';
const MOBILE = process.env.GROMO_MOBILE || '9876500013';
const assert = (c, m) => { if (!c) throw new Error(m); };
(async () => {
  const out = process.argv[2] || '.';
  const mem = await db.member.findUnique({ where: { mobile: MOBILE } });
  await db.financeCategory.deleteMany({});
  await db.auditLog.deleteMany({ where: { action: 'finance.apply' } });
  const b = await chromium.launch();
  // The PWA service worker caches /_next/static; in dev those chunk names are not content-hashed, so block it here.
  const ctx = await b.newContext({ viewport: { width: 1440, height: 960 }, serviceWorkers: 'block' });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(`${p.url()} ${e.message}`));
  // signed-out apply goes to sign-in, never to the storefront
  const anon = await p.request.get(`${BASE}/financial-services/apply/business-loan`, { maxRedirects: 0 });
  assert(anon.status() === 303 && anon.headers().location.endsWith('/sign-in'), 'signed-out apply → sign-in');
  await p.goto(`${BASE}/sign-in`); await p.fill('#mobile', MOBILE); await p.getByRole('button', { name: /code/i }).first().click();
  await p.waitForURL('**/verify-otp**'); await p.getByLabel('Verification code').fill('1234'); await p.getByRole('button', { name: /Verify/ }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/verify-otp'));
  await p.goto(`${BASE}/financial-services`);
  await p.locator('[data-financial-services]').waitFor();
  assert(await p.locator('nav a[href="/financial-services"]').count() > 0, 'nav item');
  const shown = await p.locator('[data-finance-category]').evaluateAll((a) => a.map((x) => x.dataset.financeCategory));
  assert(JSON.stringify(shown) === JSON.stringify(['business-loan', 'credit-line', 'personal-loan', 'credit-card', 'saving-account']), `defaults ${shown}`);
  await p.screenshot({ path: `${out}/finance-1440.png`, fullPage: true });
  // apply opens the storefront category in a new tab; nothing about the member is in the URL
  const [tab] = await Promise.all([ctx.waitForEvent('page'), p.locator('[data-finance-category="business-loan"]').click()]);
  await tab.waitForLoadState();
  assert(tab.url() === 'http://127.0.0.1:4598/AG01/AG01/business-loan', `storefront url ${tab.url()}`);
  await tab.close();
  const log = await db.auditLog.findMany({ where: { action: 'finance.apply' } });
  assert(log.length === 1 && log[0].actorId === mem.id && log[0].target === 'business-loan', 'click recorded');
  // admin selection: only switched-on categories show, in order; others are refused
  await db.financeCategory.createMany({ data: [
    { slug: 'credit-card', enabled: true, sort: 1 }, { slug: 'business-loan', enabled: true, sort: 2 }, { slug: 'personal-loan', enabled: false, sort: 3 },
  ] });
  await p.reload();
  await p.locator('[data-finance-category]').first().waitFor();
  const shown2 = await p.locator('[data-finance-category]').evaluateAll((a) => a.map((x) => x.dataset.financeCategory));
  assert(JSON.stringify(shown2) === JSON.stringify(['credit-card', 'business-loan']), `selection ${shown2}`);
  const off = await p.request.get(`${BASE}/financial-services/apply/personal-loan`, { maxRedirects: 0 });
  assert(off.status() === 303 && off.headers().location.endsWith('/financial-services'), 'switched-off category refused');
  const bad = await p.request.get(`${BASE}/financial-services/apply/..%2Fevil`, { maxRedirects: 0 });
  assert(bad.status() !== 200 || !bad.url().includes('4598'), 'unknown slug refused');
  // the old agent-creation route is gone; admin dashboard link needs an admin
  const old = await p.request.post(`${BASE}/financial-services/continue`, { form: { consent: 'yes' }, headers: { origin: BASE }, maxRedirects: 0 });
  assert(old.status() === 404 || old.status() === 405, `continue removed (${old.status()})`);
  const adm = await p.request.post(`${BASE}/admin/financial-services/open`, { headers: { origin: BASE }, maxRedirects: 0 });
  assert(adm.status() === 303 && adm.headers().location.endsWith('/admin/sign-in'), 'member cannot open partner dashboard');
  // phone width
  await p.setViewportSize({ width: 390, height: 844 });
  await db.financeCategory.deleteMany({});
  await p.reload();
  const sw = await p.evaluate(() => document.documentElement.scrollWidth);
  assert(sw <= 390, `overflow ${sw}`);
  await p.screenshot({ path: `${out}/finance-390.png`, fullPage: true });
  assert(!errs.length, errs.join('\n'));
  await b.close(); await db.$disconnect();
  console.log('e2e-gromo OK');
})().catch(async (e) => { console.error(e); process.exit(1); });
