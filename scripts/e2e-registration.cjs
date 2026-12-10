// Member journey (client spec): 1 basic registration (personal → address → caste → profession → mobile/email) →
// 2 OTP → 3 welcome → 4 professional profile → … → 7 upgrade membership. Usage: node scripts/e2e-registration.cjs <outdir>
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient();
const assert = (c, m) => { if (!c) throw new Error(m); };
const B = 'http://localhost:3000';
(async () => {
  const b = await chromium.launch();
  const out = process.argv[2] || '.';
  for (const [name, vp] of [['desktop', { width: 1440, height: 960 }], ['mobile', { width: 390, height: 844 }]]) {
    const ctx = await b.newContext({ viewport: vp, serviceWorkers: 'block' });
    const p = await ctx.newPage();
    const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
    const mobile = `9${String(Date.now() + (name === 'desktop' ? 0 : 7)).slice(-9)}`; // fresh number each run
    const noH = async (w) => assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `horizontal scroll (${w})`);
    const send = () => p.getByRole('button', { name: 'Send code' }).click();

    await p.goto(`${B}/register`); await p.screenshot({ path: `${out}/${name}-A1.png`, fullPage: true });
    await p.getByRole('link', { name: 'Start registration' }).filter({ visible: true }).first().click();
    await p.waitForURL('**/register/details');
    await p.evaluate(() => localStorage.clear()); await p.reload();

    // One form: all five sections on one page, one "Send code"
    await p.locator('[data-reg-form]').waitFor();
    for (const k of ['personal', 'address', 'caste', 'profession', 'contact']) await p.locator(`[data-reg-section=${k}]`).waitFor();
    assert(await p.getByRole('button', { name: 'Continue', exact: true }).count() === 0, 'no step-by-step Continue');
    assert(await p.locator('input[name=consentTerms]').isChecked(), 'terms ticked by default');
    await send();
    for (const t of ['Enter your full name.', 'Enter your date of birth.', 'Choose your gender.', 'Choose your state.', 'Choose your profession.', 'Mobile number must be 10 digits.']) await p.getByText(t, { exact: false }).first().waitFor();
    await p.locator('[data-reg-errors]').waitFor();
    assert(await p.evaluate(() => document.activeElement?.id) === 'fullName', 'first error focused');
    await p.screenshot({ path: `${out}/${name}-R-errors.png`, fullPage: true });

    // personal: DOB wheel (keyboard), age from DOB (read-only)
    await p.fill('#fullName', 'Lakshmi Murthy');
    await p.locator('#dob').click(); await p.locator('[data-dob-wheel]').waitFor();
    await p.screenshot({ path: `${out}/${name}-R1-wheel.png`, fullPage: true });
    const wheel = (l) => p.locator(`[data-wheel="${l}"]`);
    await wheel('Year').focus(); await p.keyboard.press('Home');
    for (let i = 0; i < 90; i++) await p.keyboard.press('ArrowDown');
    await wheel('Month').focus(); await p.keyboard.press('Home'); for (let i = 0; i < 7; i++) await p.keyboard.press('ArrowDown');
    await wheel('Day').focus(); await p.keyboard.press('Home'); for (let i = 0; i < 4; i++) await p.keyboard.press('ArrowDown');
    assert(await wheel('Year').getAttribute('aria-valuetext') === '1990' && await wheel('Month').getAttribute('aria-valuetext') === 'August' && await wheel('Day').getAttribute('aria-valuetext') === '5', 'wheel values');
    await p.locator('[data-dob-done]').click();
    assert((await p.locator('#dob').innerText()).includes('5 Aug 1990'), 'chosen date shown');
    const age = Number(await p.locator('[data-age]').innerText());
    const now = new Date(); const want = now.getFullYear() - 1990 - (now < new Date(now.getFullYear(), 7, 5) ? 1 : 0);
    assert(age === want, `age ${age} != ${want}`);
    const gopts = (await p.locator("#gender option").allTextContents()).filter((t) => t && !/select/i.test(t));
    assert(JSON.stringify(gopts) === JSON.stringify(["Male", "Female", "Others"]), "gender options are Male/Female/Others: " + JSON.stringify(gopts));
    await p.selectOption("#gender", "Female");

    // address: state → district list → three address lines
    assert(await p.locator('#district').count() === 0, 'district hidden before state');
    await p.selectOption('#state', 'Telangana');
    assert(await p.locator('select#district').count() === 1, 'district is a drop-down for Telangana');
    assert(await p.locator('[data-address-lines]').count() === 0, 'address lines hidden before district');
    await p.selectOption('#district', 'Hyderabad');
    await p.locator('[data-address-lines]').waitFor();
    await send(); await p.getByText('Enter this address line.').first().waitFor(); assert(await p.getByText('Enter this address line.').count() === 3, 'three address lines required');
    await p.fill('#addressLine1', 'H 1-2-3, Sai Residency'); await p.fill('#addressLine2', 'Ashok Nagar'); await p.fill('#addressLine3', 'Hyderabad 500020');

    // caste: list follows state; "Others" requires free text
    await p.getByRole('button', { name: 'Open list' }).click();
    const list = p.locator('[data-community-list] [role=option]');
    await list.nth(5).waitFor();
    assert(await list.count() > 50, 'Telangana caste list shown');
    await p.locator('[data-community-list]').getByText('Others — type your caste').click();
    await send(); await p.getByText('Type your caste as declared.').waitFor();
    await p.locator('#community').fill('Mudi');
    await p.locator('[data-community-list]').getByText('Mudiraj', { exact: false }).first().waitFor();
    await p.locator('[data-community-list]').getByText('Mudiraj', { exact: false }).first().click();
    assert(/Mudiraj/.test(await p.locator('#community').inputValue()), 'caste picked');

    // profession
    await p.locator('[data-profession=professional]').click();

    // mobile (required) + email (optional)
    await p.fill('#mobile', '98480'); await send();
    await p.getByText('Mobile number must be 10 digits.').waitFor();
    await p.fill('#mobile', mobile);
    await p.fill('#email', 'not-an-email'); await send();
    await p.getByText('or leave it empty', { exact: false }).waitFor();
    await p.fill('#email', '');
    await p.screenshot({ path: `${out}/${name}-R-filled.png`, fullPage: true }); await noH('form');
    // the draft survives a reload (save and continue later)
    await p.reload(); await p.locator('[data-reg-form]').waitFor(); await p.waitForTimeout(500);
    assert(await p.locator('#mobile').inputValue() === mobile && await p.locator('#fullName').inputValue() === 'Lakshmi Murthy', 'draft restored after reload');
    await send();

    // OTP
    await p.waitForURL('**/verify-otp');
    await p.getByLabel('Verification code').fill('999999');
    await p.getByRole('button', { name: 'Verify and continue' }).click();
    await p.getByText('That code is not right').waitFor();
    await p.getByLabel('Verification code').fill('1234');
    await p.getByRole('button', { name: 'Verify and continue' }).click();

    // 3 · welcome
    try { await p.waitForURL('**/register/complete', { timeout: 15000 }); } catch (e) { await p.screenshot({ path: `${out}/${name}-stuck.png`, fullPage: true }); console.log('URL', p.url(), errs.join(' | ').slice(0, 500)); throw e; }
    await p.getByText('Thank you for registering with BECCI. Proceed to complete your profile.').waitFor({ timeout: 8000 });
    const m = await db.member.findUnique({ where: { mobile } });
    assert(m.status === 'TEMPORARY' && m.tempNo && !m.appRef && !m.submittedAt, `registration is not a membership application (${m.status} ${m.appRef})`);
    assert(m.name === 'Lakshmi Murthy' && m.email === '' && m.dob === '1990-08-05' && m.profession === 'professional', 'member fields');
    const data = JSON.parse(m.data); const reg = data.reg;
    assert(reg.gender === 'Female' && reg.state === 'Telangana' && reg.district === 'Hyderabad' && reg.addressLine1 && reg.addressLine2 && reg.addressLine3, 'address saved');
    assert(m.communityId && /Mudiraj/.test(reg.communityName), 'caste saved');
    assert(data.bdp.primaryRole === 'professional' && data.bdp.roles.join() === 'professional', 'profession saved as primary role');
    assert(reg.consentRecord.terms === true && reg.consentRecord.comms === false, 'consent recorded');
    assert(await p.evaluate(() => localStorage.getItem('bdp-registration-draft-v3')) === null, 'draft cleared');
    await p.screenshot({ path: `${out}/${name}-A4.png`, fullPage: true }); await noH('welcome');

    // 4 · profile for the chosen profession (no second profession picker)
    await p.locator('[data-complete-profile]').click();
    await p.waitForURL('**/onboarding/professional');

    // 7 · upgrade membership
    await p.goto(`${B}/apply`);
    await p.getByRole('heading', { name: 'Upgrade to BECCI membership' }).waitFor();
    await p.screenshot({ path: `${out}/${name}-M7.png`, fullPage: true }); await noH('apply');
    console.log(name, 'OK', errs.length ? 'ERRORS: ' + errs.join(' | ') : 'no console errors');
    await ctx.close();
  }
  await b.close(); await db.$disconnect();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
