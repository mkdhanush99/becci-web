// M04 profession onboarding: sign in (test OTP) → B1 roles (artisan primary + salaried; Homemaker is exclusive and clears
// the others) → E1–E2 (primary only) → presence → verify (later); salaried F1–F2 added later from Profile.
// Needs a member registered by e2e-registration.cjs (mobile 9876500011). Usage: node scripts/e2e-onboarding.cjs <outdir>
const { chromium } = require('playwright');
(async () => {
  const out = process.argv[2] || '.';
  // Start each run from no roles, so the test is repeatable on a shared database (test members only).
  { const { PrismaClient } = require('@prisma/client'); const db = new PrismaClient();
    for (const m of await db.member.findMany({ where: { mobile: { in: ['9876500011', '9876500012'] } } })) {
      const d = JSON.parse(m.data || '{}'); if (d.bdp) { for (const k of ['roles', 'primaryRole', 'profiles', 'aspirations', 'aspirationsOther']) delete d.bdp[k]; }
      await db.member.update({ where: { id: m.id }, data: { data: JSON.stringify(d) } });
    }
    await db.$disconnect(); }
  const b = await chromium.launch();
  for (const [name, vp] of [['desktop', { width: 1440, height: 960 }], ['mobile', { width: 390, height: 844 }]]) {
    const p = await (await b.newContext({ viewport: vp })).newPage();
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto('http://localhost:3000/sign-in');
    await p.fill('#mobile', name === 'desktop' ? '9876500011' : '9876500012');
    await p.getByRole('button', { name: 'Send code' }).click();
    await p.waitForURL('**/verify-otp**');
    await p.getByLabel('Verification code').fill('1234');
    await p.getByRole('button', { name: 'Verify and continue' }).click();
    await p.waitForURL(u => !u.pathname.includes('verify-otp'));
    await p.goto('http://localhost:3000/onboarding/profession');
    for (const r of [/Business owner/, /Self-employed/, /Student/]) if (await p.getByRole('checkbox', { name: r }).getAttribute('aria-checked') === 'true') {
      await p.getByRole('checkbox', { name: r }).click();
      if (await p.getByRole('button', { name: 'Remove role' }).waitFor({ timeout: 2000 }).then(() => true, () => false)) { await p.screenshot({ path: `${out}/${name}-B1-remove-dialog.png` }); await p.getByRole('button', { name: 'Remove role' }).click(); await p.getByRole('dialog').waitFor({ state: 'detached' }).catch(() => {}); }
    }
    const checked = async (r) => (await p.getByRole('checkbox', { name: r }).getAttribute('aria-checked')) === 'true';
    for (const r of [/Artisan/, /Salaried/]) if (!(await checked(r))) await p.getByRole('checkbox', { name: r }).click();
    // Homemaker is exclusive: choosing it clears the other roles; choosing it again removes it.
    await p.getByRole('checkbox', { name: /Homemaker/ }).click();
    if ((await checked(/Artisan/)) || (await checked(/Salaried/)) || !(await checked(/Homemaker/))) throw new Error('Homemaker did not clear the other roles');
    await p.getByRole('checkbox', { name: /Homemaker/ }).click();
    for (const r of [/Artisan/, /Salaried/]) await p.getByRole('checkbox', { name: r }).click();
    await p.getByRole('button', { name: 'Continue' }).click();
    await p.waitForURL('**/onboarding/artisan');
    // E1 fields are optional (simpler forms, 236b7b9): fill them and continue.
    await p.fill('#occupation', 'Handloom weaving'); await p.fill('#specialisation', 'Pochampally ikat');
    await p.selectOption('#experience', '10+ years'); await p.selectOption('#workplace', 'Home / workshop');
    await p.getByText('Not yet', { exact: true }).click();
    await p.screenshot({ path: `${out}/${name}-E1.png`, fullPage: true });
    await p.getByRole('button', { name: 'Save and continue' }).click(); await p.waitForURL('**step=2');
    await p.getByLabel('Add item').fill('Ikat sarees'); await p.getByRole('button', { name: 'Add', exact: true }).click();
    await p.screenshot({ path: `${out}/${name}-E2.png`, fullPage: true });
    await p.getByRole('button', { name: 'Save and continue' }).click(); await p.waitForURL('**/onboarding/presence'); // artisan has two steps
    await p.locator('[data-onboarding-next]').click();
    await p.waitForURL('**/onboarding/verify');
    await p.getByRole('heading', { name: 'Aadhaar via DigiLocker (optional)' }).waitFor();
    if (await p.getByRole('heading', { name: 'Business check' }).count()) throw new Error('business check shown without a business role');
    await p.screenshot({ path: `${out}/${name}-verify.png`, fullPage: true });
    await p.locator('[data-verify-exit]').click(); await p.waitForURL('**/apply');
    // Other roles are added later from My profile; finishing one returns to Profile.
    await p.goto('http://localhost:3000/profile?tab=profile');
    if (!(await p.getByRole('link', { name: 'Add later' }).count())) throw new Error('secondary roles not offered as "Add later"');
    await p.goto('http://localhost:3000/onboarding/salaried');
    await p.fill('#employer', 'Sample Pharma Pvt Ltd'); await p.fill('#industry', 'Pharmaceuticals'); await p.fill('#designation', 'QA Officer');
    await p.selectOption('#employmentType', 'Full-time permanent'); await p.selectOption('#experience', '5–10 years'); await p.fill('#qualification', 'M.Pharm');
    await p.screenshot({ path: `${out}/${name}-F1.png`, fullPage: true });
    await p.getByRole('button', { name: 'Save and continue' }).click(); await p.waitForURL('**step=2');
    await p.getByRole('button', { name: 'Save and continue' }).click(); await p.waitForURL('**/profile?tab=profile');
    console.log(name, 'OK', errs.length ? 'ERRORS: ' + errs.join(' | ') : 'no page errors');
  }
  await b.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
