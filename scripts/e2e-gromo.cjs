// Financial Services → GroMo IndiaSales hand-off. Needs scripts/mock-gromo.cjs on 4598 and the app started with
// GROMO_STAGING_API_BASE_URL=http://127.0.0.1:4598, GROMO_STAGING_WEB_BASE_URL=http://127.0.0.1:4598,
// GROMO_STAGING_API_KEY/ENCRYPTION_KEY matching the mock and GROMO_REPORTING_TO_MOBILE=9000000002.
// Usage: node scripts/e2e-gromo.cjs <outdir>   (signs in as the active member 9876500013)
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient();
const BASE = 'http://localhost:3000', MOCK = 'http://127.0.0.1:4598';
const MOBILE = process.env.GROMO_MOBILE || '9876500013';
const assert = (c, m) => { if (!c) throw new Error(m); };
(async () => {
  const out = process.argv[2] || '.';
  await fetch(`${MOCK}/__reset`);
  const mem = await db.member.findUnique({ where: { mobile: MOBILE } });
  await db.partnerLink.deleteMany({ where: { memberId: mem.id } });
  await db.apiUsage.deleteMany({ where: { provider: 'gromo' } });
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 960 } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(`${p.url()} ${e.message}`));
  await p.goto(`${BASE}/sign-in`); await p.fill('#mobile', MOBILE); await p.getByRole('button', { name: /code/i }).first().click();
  await p.waitForURL('**/verify-otp**'); await p.getByLabel('Verification code').fill('1234'); await p.getByRole('button', { name: /Verify/ }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/verify-otp'));
  await p.goto(`${BASE}/financial-services`);
  await p.getByRole('heading', { name: 'Continue to IndiaSales' }).waitFor();
  await p.screenshot({ path: `${out}/gromo-start.png`, fullPage: true });
  assert(await p.locator('nav a[href="/financial-services"]').count() > 0, 'nav item');
  // consent is required (native required + server check)
  const st = await p.request.post(`${BASE}/financial-services/continue`, { form: {}, headers: { origin: BASE }, maxRedirects: 0 });
  assert(st.status() === 303 && st.headers().location.includes('e=consent'), 'server refuses without consent');
  const xs = await p.request.post(`${BASE}/financial-services/continue`, { form: { consent: 'yes' }, headers: { origin: 'https://evil.example' }, maxRedirects: 0 });
  assert(xs.status() === 403, 'cross-site refused');
  // first hand-off creates the account
  await p.getByRole('checkbox').check({ force: true });
  const [r1] = await Promise.all([p.waitForResponse((r) => r.url().endsWith('/financial-services/continue')), p.getByRole('button', { name: 'Continue to IndiaSales' }).click()]);
  assert(r1.status() === 303 && /^http:\/\/127\.0\.0\.1:4598\/link\/tok-/.test(r1.headers().location), 'redirects to /link/{token}');
  let calls = await (await fetch(`${MOCK}/__calls`)).json();
  assert(calls.length === 1 && calls[0].n === 'createAndLogin' && calls[0].phone === MOBILE && calls[0].rep === '9000000002' && calls[0].name === mem.name, 'createAndLogin with encrypted phone, reportingTo and name');
  assert(!calls[0].rawPhoneField.includes(MOBILE), 'phone encrypted on the wire');
  const link = await db.partnerLink.findFirst({ where: { memberId: mem.id } });
  assert(link && link.state === 'linked' && link.environment === 'staging' && link.consentAt, 'link stored');
  // second hand-off uses transfer-token
  await p.goto(`${BASE}/financial-services`);
  await p.getByText('Account linked').waitFor();
  await p.screenshot({ path: `${out}/gromo-linked.png`, fullPage: true });
  await p.getByRole('checkbox').check({ force: true });
  const [r2] = await Promise.all([p.waitForResponse((r) => r.url().endsWith('/financial-services/continue')), p.getByRole('button', { name: 'Open IndiaSales' }).click()]);
  assert(r2.status() === 303 && r2.headers().location.includes('/link/tok-'), 'transfer-token redirect');
  calls = await (await fetch(`${MOCK}/__calls`)).json();
  assert(calls.length === 2 && calls[1].n === 'transfer-token', 'transfer-token used for linked member');
  // nothing sensitive in logs/storage
  const usage = await db.apiUsage.findMany({ where: { provider: 'gromo' } });
  const blob = JSON.stringify(usage) + JSON.stringify(await db.partnerLink.findMany()) + JSON.stringify(await db.auditLog.findMany({ where: { action: 'partner.gromo.handoff' } }));
  assert(usage.length === 2 && usage.every((u) => u.key === mem.id), 'usage keyed by member id');
  assert(!blob.includes(MOBILE) && !blob.includes('tok-') && !blob.includes('9000000002'), 'no phone or token stored');
  // phone at mobile width
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto(`${BASE}/financial-services`);
  const sw = await p.evaluate(() => document.documentElement.scrollWidth);
  assert(sw <= 390, `overflow ${sw}`);
  await p.screenshot({ path: `${out}/gromo-390.png`, fullPage: true });
  assert(!errs.length, errs.join('\n'));
  await b.close(); await db.$disconnect();
  console.log('e2e-gromo OK');
})().catch(async (e) => { console.error(e); process.exit(1); });
