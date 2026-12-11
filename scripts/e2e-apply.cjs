// Step 7 · Upgrade membership. Registration is separate from admission: a member registered by e2e-registration.cjs is
// TEMPORARY with no application reference, /apply offers the upgrade with the admin-managed categories, and applying
// makes it SUBMITTED with a BECCI-APP reference and shows the status. Usage: node scripts/e2e-apply.cjs <outdir>
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient();
(async () => {
  const out = process.argv[2] || '.';
  const m0 = process.env.APPLY_MOBILE
    ? await db.member.findFirst({ where: { mobile: process.env.APPLY_MOBILE } })
    : await db.member.findFirst({ where: { name: 'Lakshmi Murthy', status: 'TEMPORARY', role: 'member' }, orderBy: { createdAt: 'desc' } });
  if (m0?.status !== 'TEMPORARY' || m0.appRef) throw new Error(`expected a registered (TEMPORARY) member without an application, got ${m0?.status} ${m0?.appRef}`);
  const mobile = m0.mobile;
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 1440, height: 960 }, serviceWorkers: 'block' })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:3000/sign-in');
  await p.fill('#mobile', mobile);
  await p.getByRole('button', { name: 'Send code' }).click();
  await p.waitForURL('**/verify-otp**');
  await p.getByLabel('Verification code').fill('1234');
  await p.getByRole('button', { name: 'Verify and continue' }).click();
  await p.waitForURL(u => !u.pathname.includes('verify-otp'));
  await p.goto('http://localhost:3000/passport');
  if (await p.locator('[data-membership-banner], [data-journey]').count()) throw new Error('membership/checklist still on the Passport hub');
  await p.goto('http://localhost:3000/apply');
  await p.getByRole('heading', { name: 'Upgrade to BECCI membership' }).waitFor();
  const cats = await db.category.count({ where: { name: { in: ['Affiliate Membership', 'Associate Membership'] }, fee: { gt: 0 } } });
  if (cats && (await p.locator('[data-membership-categories] [data-plan]').count()) !== cats) throw new Error('plans not listed');
  await p.screenshot({ path: `${out}/apply-upgrade.png`, fullPage: true });
  await p.getByRole('button', { name: 'Apply for membership' }).click();
  await p.getByText('Confirm the declaration', { exact: false }).waitFor().catch(async () => { if (p.url().endsWith('/apply') && await p.getByRole('heading', { name: 'Membership status' }).count()) throw new Error('applied without the declaration'); });
  await p.locator('input[name=declare]').check({ force: true });
  await p.getByRole('button', { name: 'Apply for membership' }).click();
  await p.getByRole('heading', { name: 'Membership status' }).waitFor();
  const m = await db.member.findUnique({ where: { mobile }, select: { status: true, appRef: true } });
  if (m.status !== 'SUBMITTED' || !/^BECCI-APP-\d{4}-\d{6}$/.test(m.appRef ?? '')) throw new Error(`expected SUBMITTED after applying, got ${m.status} ${m.appRef}`);
  await p.locator('[data-apply-status]').getByText(m.appRef).waitFor();
  await p.locator('[data-stage="current"]').waitFor();
  await p.setViewportSize({ width: 390, height: 844 });
  await p.reload(); await p.locator('[data-apply-status]').waitFor();
  await p.screenshot({ path: `${out}/apply-status-390.png`, fullPage: true });
  if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw new Error('horizontal overflow at 390');
  console.log('membership OK', m.appRef, errs.length ? 'ERRORS: ' + errs.join(' | ') : 'no page errors');
  await b.close(); await db.$disconnect();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
