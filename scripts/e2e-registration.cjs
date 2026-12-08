// Registration: name → mobile → email (terms ticked by default) → OTP → Passport ready (membership under review)
// → profession → role details. Usage: node scripts/e2e-registration.cjs <outdir>
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient();
const assert = (c, m) => { if (!c) throw new Error(m); };
(async () => {
  const b = await chromium.launch();
  const out = process.argv[2] || '.';
  for (const [name, vp] of [['desktop', { width: 1440, height: 960 }], ['mobile', { width: 390, height: 844 }]]) {
    const ctx = await b.newContext({ viewport: vp });
    const p = await ctx.newPage();
    const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
    const mobile = name === 'desktop' ? '9876500011' : '9876500012';
    await p.goto('http://localhost:3000/register'); await p.screenshot({ path: `${out}/${name}-A1.png`, fullPage: true });
    await p.getByRole('link', { name: 'Start registration' }).filter({ visible: true }).first().click();
    await p.waitForURL('**/register/details');
    await p.evaluate(() => localStorage.clear()); await p.reload();
    // 1 · name
    await p.locator('[data-reg-step=fullName]').waitFor();
    assert(await p.locator('#fullName').evaluate((e) => e === document.activeElement), 'name field focused');
    await p.getByRole('button', { name: 'Continue', exact: true }).click();
    await p.getByText('Enter your full name.').waitFor();
    await p.screenshot({ path: `${out}/${name}-R1-error.png`, fullPage: true });
    await p.fill('#fullName', 'Lakshmi Murthy'); await p.keyboard.press('Enter');
    // 2 · mobile
    await p.locator('[data-reg-step=mobile]').waitFor();
    await p.fill('#mobile', '98480'); await p.keyboard.press('Enter');
    await p.getByText('Mobile number must be 10 digits.').waitFor();
    await p.fill('#mobile', mobile);
    await p.screenshot({ path: `${out}/${name}-R2.png`, fullPage: true });
    await p.getByRole('button', { name: 'Continue', exact: true }).click();
    // 3 · email + terms (ticked by default; marketing not ticked)
    await p.locator('[data-reg-step=email]').waitFor();
    assert(await p.locator('input[name=consentTerms]').isChecked(), 'terms ticked by default');
    assert(!(await p.locator('input[name=consentComms]').isChecked()), 'updates not ticked by default');
    await p.fill('#email', 'lakshmi@example.in');
    await p.screenshot({ path: `${out}/${name}-R3.png`, fullPage: true });
    // Unticking terms blocks; ticking again continues
    await p.locator('input[name=consentTerms]').uncheck({ force: true });
    await p.getByRole('button', { name: 'Send code' }).click();
    await p.getByText('Agree to the Terms').waitFor();
    await p.locator('input[name=consentTerms]').check({ force: true });
    await p.getByRole('button', { name: 'Send code' }).click();
    await p.waitForURL('**/verify-otp');
    await p.getByLabel('Verification code').fill('999999');
    await p.getByRole('button', { name: 'Verify and continue' }).click();
    await p.getByText('That code is not right').waitFor();
    await p.getByLabel('Verification code').fill('1234');
    await p.getByRole('button', { name: 'Verify and continue' }).click();
    await p.waitForURL('**/register/complete');
    await p.getByRole('heading', { name: 'Your Digital Passport is ready' }).waitFor({ timeout: 8000 });
    await p.getByText('Membership under review').waitFor();
    const m = await db.member.findUnique({ where: { mobile } });
    assert(m.status === 'SUBMITTED' && /^BECCI-APP-\d{4}-\d{6}$/.test(m.appRef) && m.name === 'Lakshmi Murthy' && m.email === 'lakshmi@example.in', `member ${m.status} ${m.appRef}`);
    const reg = JSON.parse(m.data).reg;
    assert(reg.consentRecord.terms === true && reg.consentRecord.comms === false, 'consent recorded');
    assert(await p.evaluate(() => localStorage.getItem('bdp-registration-draft-v2')) === null, 'draft cleared');
    await p.screenshot({ path: `${out}/${name}-A4.png`, fullPage: true });
    await p.getByRole('link', { name: 'Continue: Your profession' }).click();
    await p.waitForURL('**/onboarding/profession');
    await p.getByRole('checkbox', { name: /Self-employed/ }).click();
    await p.getByRole('checkbox', { name: /Student/ }).click();
    await p.screenshot({ path: `${out}/${name}-B1.png`, fullPage: true });
    await p.getByRole('button', { name: 'Continue', exact: true }).click();
    await p.waitForURL('**/onboarding/professional');
    console.log(name, 'OK', errs.length ? 'ERRORS: ' + errs.join(' | ') : 'no console errors');
    await ctx.close();
  }
  await b.close(); await db.$disconnect();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
