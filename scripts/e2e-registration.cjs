// Member journey (client spec): 1 basic registration (personal → address → caste → profession → mobile/email) →
// 2 OTP → 3 welcome → 4 professional profile → … → 7 upgrade membership. Usage: node scripts/e2e-registration.cjs <outdir>
// Against `next dev`: random numbers and the dev code 1234. Against `next start`: set E2E_MOBILES="a,b" and E2E_OTP to
// the server's TEST_MOBILES / TEST_MOBILE_OTP (no SMS is sent to test numbers); existing members on those numbers are removed.
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient();
const assert = (c, m) => { if (!c) throw new Error(m); };
const B = 'http://localhost:3000';
const FIXED = (process.env.E2E_MOBILES || '').split(',').filter(Boolean), CODE = process.env.E2E_OTP || '1234';
(async () => {
  const b = await chromium.launch();
  const out = process.argv[2] || '.';
  for (const [name, vp] of [['desktop', { width: 1440, height: 960 }], ['mobile', { width: 390, height: 844 }]]) {
    const ctx = await b.newContext({ viewport: vp, serviceWorkers: 'block' });
    const p = await ctx.newPage();
    const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
    const mobile = FIXED.length ? FIXED[name === 'desktop' ? 0 : 1] : `9${String(Date.now() + (name === 'desktop' ? 0 : 7)).slice(-9)}`; // fresh number each run
    if (FIXED.length) { const old = await db.member.findUnique({ where: { mobile } }); if (old) { await db.session.deleteMany({ where: { memberId: old.id } }); await db.otp.deleteMany({ where: { mobile } }); await db.member.delete({ where: { id: old.id } }); } }
    const noH = async (w) => assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `horizontal scroll (${w})`);
    const send = () => p.locator('[data-review-button]').click();
    const full = name === 'desktop'; // desktop: every optional path; mobile: the shortest valid path

    await p.goto(`${B}/register`); await p.screenshot({ path: `${out}/${name}-A1.png`, fullPage: true });
    await p.getByRole('link', { name: 'Start registration' }).filter({ visible: true }).first().click();
    await p.waitForURL('**/register/details');
    await p.evaluate(() => localStorage.clear()); await p.reload();

    // One form: mobile first, then the other five sections on one page, then a review screen
    await p.locator('[data-reg-form]').waitFor();
    for (const k of ['mobile', 'personal', 'address', 'caste', 'profession', 'contact']) await p.locator(`[data-reg-section=${k}]`).waitFor();
    assert(await p.getByRole('button', { name: 'Continue', exact: true }).count() === 0, 'no step-by-step Continue');
    assert(await p.locator('input[name=consentTerms]').isChecked(), 'terms ticked by default');
    await send();
    for (const t of ['Enter your full name.', 'Enter your date of birth.', 'Choose your gender.', 'Choose the state.', 'Choose at least one.', 'Mobile number must be 10 digits.']) await p.getByText(t, { exact: false }).first().waitFor();
    await p.locator('[data-reg-errors]').waitFor();
    assert(await p.evaluate(() => document.activeElement?.id) === 'mobile', 'first error (mobile) focused');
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

    // disability: optional; "Yes" needs consent; never kept in the device draft
    assert(await p.locator('[data-disability]').getByText('Optional').count() === 1, 'disability optional');
    if (full) {
      await p.locator('label:has(#disability-Yes)').click(); await send();
      await p.getByText('Give your consent to record this', { exact: false }).waitFor();
      await p.locator('[data-disability]').getByText('I consent to BECCI recording', { exact: false }).click();
    }

    // address for communication: state → district list → door, street, city, PIN; correspondence and permanent default to "same"
    assert(await p.locator('#district').count() === 0, 'district hidden before state');
    await p.selectOption('#state', 'Telangana');
    assert(await p.locator('select#district').count() === 1, 'district is a drop-down for Telangana');
    assert(await p.locator('[data-address-lines=comm]').count() === 0, 'address lines hidden before district');
    await p.selectOption('#district', 'Hyderabad');
    await p.locator('[data-address-lines=comm]').waitFor();
    assert(await p.locator('input[name=corrSame]').isChecked() && await p.locator('input[name=permSame]').isChecked(), 'same-as ticked by default');
    assert(await p.locator('[data-address=corr]').count() === 0, 'no repeated address when same');
    await send();
    for (const t of ['Enter the door or building.', 'Enter the street or locality.', 'Enter the village, town or city.', 'PIN code must be 6 digits.']) await p.getByText(t).first().waitFor();
    await p.fill('#addressLine1', 'H 1-2-3, Sai Residency'); await p.fill('#addressLine2', 'Ashok Nagar'); await p.fill('#addressLine3', 'Hyderabad'); await p.fill('#pin', '500020');
    assert(await p.locator('#comm-country').inputValue() === 'India', 'country India');
    if (full) {
      await p.locator('[data-same-as=corrSame]').getByText('Same as address for communication').click();
      await p.locator('[data-address=corr]').waitFor();
      await p.selectOption('#corrState', 'Andhra Pradesh'); await p.selectOption('#corrDistrict', { index: 1 });
      await p.fill('#corrLine1', 'Plot 7'); await p.fill('#corrLine2', 'MG Road'); await p.fill('#corrLine3', 'Vijayawada'); await p.fill('#corrPin', '52001');
      await send(); await p.getByText('PIN code must be 6 digits.').waitFor();
      await p.fill('#corrPin', '520010');
    }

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

    // roles: several may be chosen; the first is the main role. MSME only for enterprise roles.
    if (full) {
      await p.locator('[data-profession=professional]').click(); await p.locator('[data-profession=business]').click();
      assert(await p.locator('[data-profession=professional] [data-main-role]').count() === 1, 'first chosen is main role');
      await p.locator('[data-msme]').waitFor();
      await p.locator('label:has(#msme-Yes)').click();
      await p.fill('#udyam', 'UDYAM-12'); await send(); await p.getByText('Enter the Udyam number like', { exact: false }).waitFor();
      await p.getByText('Choose Micro, Small or Medium.').waitFor();
      await p.fill('#udyam', 'udyam-ts-02-0012345'); await p.selectOption('#enterpriseCategory', 'Micro');
    } else {
      await p.locator('[data-profession=student]').click();
      assert(await p.locator('[data-msme]').count() === 0, 'no MSME question for a student');
    }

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
    assert(!/disability/.test(await p.evaluate(() => localStorage.getItem('bdp-registration-draft-v4') || '')), 'disability never in device draft');
    if (full) { await p.locator('label:has(#disability-Yes)').click(); await p.locator('[data-disability]').getByText('I consent to BECCI recording', { exact: false }).click(); }

    // review screen: every section, edit returns to the form, confirm sends the code
    await send();
    await p.locator('[data-reg-review]').waitFor();
    assert(await p.locator('[data-review-section]').count() === 6, 'six review sections');
    const rv = await p.locator('[data-reg-review]').innerText();
    assert(rv.includes('Lakshmi Murthy') && rv.includes('500020') && rv.includes('Not verified yet'), 'review shows entries');
    if (full) assert(rv.includes('UDYAM-TS-02-0012345') && rv.includes('Vijayawada') && /Yes · consent given/.test(rv), 'review shows MSME, correspondence, disability');
    else assert(rv.includes('Not answered') && rv.includes('Same as address for communication'), 'review shows defaults');
    await p.screenshot({ path: `${out}/${name}-R-review.png`, fullPage: true }); await noH('review');
    await p.locator('[data-edit=contact]').click(); await p.locator('[data-reg-form]').waitFor();
    assert(await p.locator('#mobile').inputValue() === mobile, 'edit keeps values');
    await send(); await p.locator('[data-reg-review]').waitFor();
    await p.locator('[data-confirm]').click();

    // OTP
    await p.waitForURL('**/verify-otp');
    await p.getByLabel('Verification code').fill(CODE === '999999' ? '999998' : '999999');
    await p.getByRole('button', { name: 'Verify and continue' }).click();
    await p.getByText('That code is not right').waitFor();
    await p.getByLabel('Verification code').fill(CODE);
    await p.getByRole('button', { name: 'Verify and continue' }).click();

    // 3 · welcome
    try { await p.waitForURL('**/register/complete', { timeout: 15000 }); } catch (e) { await p.screenshot({ path: `${out}/${name}-stuck.png`, fullPage: true }); console.log('URL', p.url(), errs.join(' | ').slice(0, 500)); throw e; }
    await p.getByText('Thank you for registering with BECCI. Proceed to complete your profile.').waitFor({ timeout: 8000 });
    const m = await db.member.findUnique({ where: { mobile } });
    assert(m.status === 'TEMPORARY' && m.tempNo && !m.appRef && !m.submittedAt, `registration is not a membership application (${m.status} ${m.appRef})`);
    const main = full ? 'professional' : 'student';
    assert(m.name === 'Lakshmi Murthy' && m.email === '' && m.dob === '1990-08-05' && m.profession === main, 'member fields');
    const data = JSON.parse(m.data); const reg = data.reg;
    assert(reg.gender === 'Female' && reg.state === 'Telangana' && reg.district === 'Hyderabad' && reg.addressLine1 && reg.addressLine2 && reg.addressLine3 && reg.pin === '500020', 'address saved');
    assert(reg.addresses.communication.country === 'India' && reg.addresses.permanent.sameAs === 'communication', 'address set saved');
    assert(m.communityId && /Mudiraj/.test(reg.communityName) && reg.communityDeclaration.basis === 'self-declared', 'caste saved as declaration');
    assert(data.bdp.primaryRole === main && data.bdp.roles.join() === (full ? 'professional,business' : 'student'), 'roles saved, first is main');
    assert(!/disability/i.test(JSON.stringify(reg)), 'disability not in the general record');
    if (full) {
      assert(reg.addresses.correspondence.city === 'Vijayawada' && reg.addresses.correspondence.pin === '520010', 'correspondence saved');
      assert(reg.msme.status === 'Yes' && reg.msme.udyam === 'UDYAM-TS-02-0012345' && reg.msme.enterpriseCategory === 'Micro' && reg.msme.verified === false, 'MSME saved as unverified');
      assert(data.sensitive.disability && !/Yes/.test(data.sensitive.disability), 'disability stored encrypted');
    } else {
      assert(reg.msme === null && !data.sensitive.disability && reg.addresses.correspondence.sameAs === 'communication', 'minimal path saved');
    }
    assert(reg.consentRecord.terms === true && reg.consentRecord.comms === false, 'consent recorded');
    assert(await p.evaluate(() => localStorage.getItem('bdp-registration-draft-v4')) === null, 'draft cleared');
    await p.screenshot({ path: `${out}/${name}-A4.png`, fullPage: true }); await noH('welcome');

    // 4 · profile for the chosen profession (no second profession picker)
    await p.locator('[data-complete-profile]').click();
    await p.waitForURL(`**/onboarding/${main}`);

    // 7 · upgrade membership
    await p.goto(`${B}/apply`);
    await p.getByRole('heading', { name: 'Upgrade to BECCI membership' }).waitFor();
    await p.screenshot({ path: `${out}/${name}-M7.png`, fullPage: true }); await noH('apply');
    console.log(name, 'OK', errs.length ? 'ERRORS: ' + errs.join(' | ') : 'no console errors');
    await ctx.close();
  }
  await b.close(); await db.$disconnect();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
