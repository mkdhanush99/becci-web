// Member journey (client spec): 1 basic registration (mobile → personal → address (optional) → caste → profession → email) →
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
    const send = () => p.locator('[data-register-button]').click();
    const full = name === 'desktop'; // desktop: every optional path; mobile: the shortest valid path

    await p.goto(`${B}/register`); await p.screenshot({ path: `${out}/${name}-A1.png`, fullPage: true });
    await p.getByRole('link', { name: 'Start registration' }).filter({ visible: true }).first().click();
    await p.waitForURL('**/register/details');
    await p.evaluate(() => localStorage.clear()); await p.reload();

    // One form: mobile first, then the other five sections on one page; Register sends the code (no review screen)
    await p.locator('[data-reg-form]').waitFor();
    for (const k of ['mobile', 'personal', 'address', 'caste', 'profession', 'contact']) await p.locator(`[data-reg-section=${k}]`).waitFor();
    assert(await p.getByRole('button', { name: 'Continue', exact: true }).count() === 0, 'no step-by-step Continue');
    assert(await p.locator('input[name=consentTerms]').isChecked(), 'terms ticked by default');
    assert(/^register$/i.test((await p.locator('[data-register-button]').innerText()).trim()), 'button reads Register');
    assert(await p.getByRole('button', { name: /review/i }).count() === 0, 'no review step');
    await send();
    for (const t of ['Enter your full name.', 'Enter your date of birth as DD/MM/YYYY.', 'Choose your gender.', 'Choose your state for the caste list.', 'Choose at least one.', 'Mobile number must be 10 digits.']) await p.getByText(t, { exact: false }).first().waitFor();
    await p.locator('[data-reg-errors]').waitFor();
    assert(await p.evaluate(() => document.activeElement?.id) === 'mobile', 'first error (mobile) focused');
    for (const t of ['Enter the door or building.', 'Enter the street or locality.', 'Choose the state.']) assert(await p.getByText(t).count() === 0, `address is optional (${t})`);
    await p.screenshot({ path: `${out}/${name}-R-errors.png`, fullPage: true });

    // mobile: an already registered number is flagged as soon as it is typed, and Register stops on it
    await p.fill('#mobile', '9999999999');
    await p.locator('[data-mobile-taken]').waitFor();
    assert(/already registered/.test(await p.locator('[data-mobile-taken]').innerText()), 'already registered notice');
    assert(await p.locator('[data-mobile-signin]').getAttribute('href') === '/sign-in', 'sign-in link');
    await p.screenshot({ path: `${out}/${name}-R-mobile-taken.png`, fullPage: true });
    await send(); await p.getByText('This mobile number is already registered.', { exact: true }).waitFor();
    assert(p.url().endsWith('/register/details'), 'stays on the form');
    await p.fill('#mobile', mobile);
    await p.waitForTimeout(600);
    assert(await p.locator('[data-mobile-taken]').count() === 0, 'notice clears for a new number');

    // personal: DOB typed as DD/MM/YYYY (slashes added), an impossible date is flagged, age from DOB (read-only)
    await p.fill('#fullName', 'Lakshmi Murthy');
    await p.locator('#dob').fill('31021990');
    assert(await p.locator('#dob').inputValue() === '31/02/1990', 'slashes added');
    await p.getByText('This date does not exist', { exact: false }).waitFor();
    // strict typing: impossible digits are refused, single digits padded
    await p.locator('#dob').fill('2041979');
    assert(await p.locator('#dob').inputValue() === '20/04/1979', 'month 41 cannot be typed');
    await p.locator('#dob').fill('15052020');
    await p.getByText('You must be at least 12 years old.').waitFor();
    await p.locator('#dob').fill('01011900');
    await p.getByText('Age cannot be more than 100', { exact: false }).waitFor();
    await p.locator('#dob').fill('01012030');
    await p.getByText('Date of birth cannot be in the future.').waitFor();
    await p.locator('#dob').fill('05081990');
    assert(await p.locator('#dob').inputValue() === '05/08/1990', 'typed date shown');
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
      await p.getByText('Choose the type of disability.').waitFor(); await p.getByText('Choose your certificate status.').waitFor();
      await p.selectOption('#disabilityType', 'Locomotor disability'); await p.selectOption('#disabilityCert', 'Applied, waiting for certificate');
      await p.locator('[data-disability]').getByText('I consent to BECCI recording', { exact: false }).click();
    }

    // addresses: permanent first, then correspondence ("same as permanent" unticked). Both may be skipped.
    const secs = await p.locator('[data-reg-section=address] h3').allInnerTexts();
    assert(secs[0] === 'Permanent address' && secs[1] === 'Correspondence address' && secs.length === 2, 'permanent then correspondence: ' + secs);
    assert(!(await p.locator('input[name=corrSame]').isChecked()), 'same-as unticked by default');
    assert(await p.locator('[data-address=corr]').count() === 1, 'correspondence address shown while unticked');
    assert(await p.locator('[data-same-as=corrSame]').getByText('Same as permanent address').count() === 1, 'same-as label');
    assert(await p.locator('[data-reg-section=address]').getByText('Required').count() >= 2, 'fields still marked Required');
    if (full) {
      assert(await p.locator('#district').count() === 0, 'district hidden before state');
      await p.selectOption('#state', 'Telangana');
      assert(await p.locator('select#district').count() === 1, 'district is a drop-down for Telangana');
      assert(await p.locator('[data-address-lines=comm]').count() === 0, 'address lines hidden before district');
      await p.selectOption('#district', 'Hyderabad');
      await p.locator('[data-address-lines=comm]').waitFor();
      assert(await p.locator('#casteState').count() === 0, 'caste section uses the address state');
      await p.fill('#addressLine1', 'H 1-2-3, Sai Residency'); await p.fill('#addressLine2', 'Ashok Nagar'); await p.fill('#addressLine3', 'Hyderabad'); await p.fill('#pin', '5000');
      await send(); await p.getByText('PIN code must be 6 digits.').first().waitFor();
      await p.fill('#pin', '500020');
      assert(await p.locator('#comm-country').inputValue() === 'India', 'country India');
      await p.locator('[data-same-as=corrSame]').getByText('Same as permanent address').click();
      assert(await p.locator('[data-address=corr]').count() === 0, 'ticked: no repeated address');
      await p.locator('[data-same-as=corrSame]').getByText('Same as permanent address').click();
      await p.locator('[data-address=corr]').waitFor();
      await p.selectOption('#corrState', 'Andhra Pradesh'); await p.selectOption('#corrDistrict', { index: 1 });
      await p.fill('#corrLine1', 'Plot 7'); await p.fill('#corrLine2', 'MG Road'); await p.fill('#corrLine3', 'Vijayawada'); await p.fill('#corrPin', '52001');
      await send(); await p.getByText('PIN code must be 6 digits.').waitFor();
      await p.fill('#corrPin', '520010');
    } else {
      // address skipped: the caste section asks for the state
      await p.locator('#casteState').waitFor();
      await p.selectOption('#casteState', 'Telangana');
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

    // roles: several may be chosen; the first is the main role. No MSME / Udyam question for any role.
    if (full) {
      await p.locator('[data-profession=professional]').click(); await p.locator('[data-profession=business]').click();
      assert(await p.locator('[data-profession=professional] [data-main-role]').count() === 1, 'first chosen is main role');
      assert(await p.locator('[data-msme], #udyam').count() === 0, 'no MSME / Udyam question at registration');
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
    // ordinary answers come back; private details are never kept on the device and are entered again
    assert(await p.locator('#fullName').inputValue() === 'Lakshmi Murthy', 'draft restored after reload');
    const kept = await p.evaluate(() => JSON.stringify(localStorage));
    for (const x of [mobile, '1990', 'Mudiraj', 'communityId', 'disability', 'Sai Residency', '500020', 'MG Road']) assert(!kept.includes(x), `private detail kept on the device: ${x}`);
    await p.locator('[data-restored]').waitFor();
    await p.fill('#mobile', mobile); await p.locator('#dob').fill('05081990');
    if (full) { await p.fill('#addressLine1', 'H 1-2-3, Sai Residency'); await p.fill('#addressLine2', 'Ashok Nagar'); await p.fill('#pin', '500020'); await p.fill('#corrLine1', 'Plot 7'); await p.fill('#corrLine2', 'MG Road'); await p.fill('#corrPin', '520010'); }
    else await p.selectOption('#casteState', 'Telangana');
    await p.getByRole('button', { name: 'Open list' }).click(); await p.locator('[data-community-list] [role=option]').nth(5).waitFor();
    await p.locator('#community').fill('Mudi'); await p.locator('[data-community-list]').getByText('Mudiraj', { exact: false }).first().click();
    if (full) { await p.locator('label:has(#disability-Yes)').click(); await p.selectOption('#disabilityType', 'Locomotor disability'); await p.selectOption('#disabilityCert', 'Applied, waiting for certificate'); await p.locator('[data-disability]').getByText('I consent to BECCI recording', { exact: false }).click(); }

    // Register sends the code at once; the next screen asks for it
    await send();
    await p.locator('[data-register-button]').getByText('Registering', { exact: false }).waitFor({ timeout: 3000 }).catch(() => {});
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
    // No review step: a verified mobile approves the application at once. Membership starts only after payment.
    assert(m.status === 'APPROVED' && m.tempNo && /^BECCI-APP-\d{4}-\d{6}$/.test(m.appRef ?? '') && !m.memberNo, `registration not approved automatically (${m.status} ${m.appRef} ${m.memberNo})`);
    const main = full ? 'professional' : 'student';
    assert(m.name === 'Lakshmi Murthy' && m.email === '' && m.dob === '1990-08-05' && m.profession === main, 'member fields');
    const data = JSON.parse(m.data); const reg = data.reg;
    assert(reg.gender === 'Female' && reg.state === 'Telangana' && m.state === 'Telangana', 'state saved');
    assert(reg.addresses.primary === 'permanent' && reg.addresses.permanent.country === 'India' && !reg.addresses.communication, 'address set saved (permanent first)');
    assert(m.communityId && /Mudiraj/.test(reg.communityName) && reg.communityDeclaration.basis === 'self-declared', 'caste saved as declaration');
    assert(data.bdp.primaryRole === main && data.bdp.roles.join() === (full ? 'professional,business' : 'student'), 'roles saved, first is main');
    assert(!/disability/i.test(JSON.stringify(reg)), 'disability not in the general record');
    if (full) {
      assert(reg.district === 'Hyderabad' && m.district === 'Hyderabad' && reg.addressLine1 && reg.addressLine2 && reg.addressLine3 && reg.pin === '500020' && reg.addresses.permanent.city === 'Hyderabad', 'permanent address saved');
      assert(reg.addresses.correspondence.city === 'Vijayawada' && reg.addresses.correspondence.pin === '520010', 'correspondence saved');
      assert(reg.msme === null, 'no MSME saved at registration');
      assert(data.sensitive.disability && !/Yes/.test(data.sensitive.disability), 'disability stored encrypted');
    } else {
      assert(reg.msme === null && !data.sensitive.disability && !reg.addressLine1 && !reg.pin && reg.district === '' && !reg.addresses.correspondence.city && !reg.addresses.correspondence.sameAs, 'minimal path saved (address skipped)');
    }
    assert(reg.consentRecord.terms === true && reg.consentRecord.comms === false, 'consent recorded');
    assert(await p.evaluate(() => localStorage.getItem('bdp-registration-draft-v5')) === null, 'draft cleared');
    await p.screenshot({ path: `${out}/${name}-A4.png`, fullPage: true }); await noH('welcome');

    // 4 · profile for the chosen profession (no second profession picker)
    await p.locator('[data-complete-profile]').click();
    await p.waitForURL(`**/onboarding/${main}`);

    // 7 · already approved: /apply shows the status and the next step is to choose a plan and pay
    await p.goto(`${B}/apply`);
    await p.getByRole('heading', { name: 'Membership status' }).waitFor();
    await p.getByRole('link', { name: 'Choose a plan and pay' }).first().waitFor();
    await p.screenshot({ path: `${out}/${name}-M7.png`, fullPage: true }); await noH('apply');
    console.log(name, 'OK', errs.length ? 'ERRORS: ' + errs.join(' | ') : 'no console errors');
    await ctx.close();
  }
  await b.close(); await db.$disconnect();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
