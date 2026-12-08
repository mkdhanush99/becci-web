// Registration is the membership application: a member registered by e2e-registration.cjs (9876500012) is SUBMITTED
// with a BECCI-APP reference, sees "Under review" and the seven-step journey on the Passport hub, no separate
// "Apply for membership" step, and /apply shows the application status. Usage: node scripts/e2e-apply.cjs <outdir>
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient();
(async () => {
  const out = process.argv[2] || '.';
  const mobile = process.env.APPLY_MOBILE || '9876500012';
  const m = await db.member.findFirst({ where: { mobile }, select: { status: true, appRef: true } });
  if (m?.status !== 'SUBMITTED' || !/^BECCI-APP-\d{4}-\d{6}$/.test(m.appRef ?? '')) throw new Error(`expected SUBMITTED after registration, got ${m?.status} ${m?.appRef}`);
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 1440, height: 960 } })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:3000/sign-in');
  await p.fill('#mobile', mobile);
  await p.getByRole('button', { name: 'Send code' }).click();
  await p.waitForURL('**/verify-otp**');
  await p.getByLabel('Verification code').fill('1234');
  await p.getByRole('button', { name: 'Verify and continue' }).click();
  await p.waitForURL(u => !u.pathname.includes('verify-otp'));
  await p.goto('http://localhost:3000/dashboard');
  if (await p.getByText('Apply for BECCI membership').count()) throw new Error('separate apply step still offered');
  await p.goto('http://localhost:3000/passport');
  // The Passport hub has one purpose: no membership banner or onboarding checklist on it.
  if (await p.locator('[data-membership-banner], [data-journey]').count()) throw new Error('membership/checklist still on the Passport hub');
  const pct = await p.locator('[data-completion-block] [role=progressbar]').getAttribute('aria-valuenow');
  if (!/^\d+$/.test(pct ?? '')) throw new Error('completion missing');
  await p.locator('[data-share-nudge]').getByRole('link', { name: 'WhatsApp' }).waitFor();
  await p.screenshot({ path: `${out}/apply-passport-hub.png`, fullPage: true });
  await p.goto('http://localhost:3000/apply');
  await p.getByRole('heading', { name: 'Membership status' }).waitFor();
  await p.locator('[data-apply-status]').getByText(m.appRef).waitFor();
  await p.locator('[data-apply-status]').getByText('Submitted on').waitFor();
  await p.locator('[data-stage="current"]').waitFor();
  await p.getByRole('link', { name: 'View submitted application' }).waitFor();
  if (await p.getByRole('button', { name: 'Submit membership application' }).count()) throw new Error('apply form shown');
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto('http://localhost:3000/passport');
  await p.locator('[data-completion-block]').waitFor();
  await p.screenshot({ path: `${out}/apply-passport-hub-390.png`, fullPage: true });
  if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) throw new Error('horizontal overflow at 390');
  console.log('membership OK', m.appRef, errs.length ? 'ERRORS: ' + errs.join(' | ') : 'no page errors');
  await b.close(); await db.$disconnect();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
