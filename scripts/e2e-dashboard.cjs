// Member shell + T1 dashboard. Needs members 9876500011 (onboarded) and 9876500013 (new registrant, no roles).
const { chromium } = require('playwright');
(async () => {
  const out = process.argv[2] || '.';
  const b = await chromium.launch();
  const signIn = async (p, mobile) => {
    await p.goto('http://localhost:3000/sign-in'); await p.fill('#mobile', mobile);
    await p.getByRole('button', { name: 'Send code' }).click(); await p.waitForURL('**/verify-otp**');
    await p.getByLabel('Verification code').fill('1234'); await p.getByRole('button', { name: 'Verify and continue' }).click();
    await p.waitForURL('**/dashboard');
  };
  for (const [who, mobile] of [['returning', '9876500011'], ['new', '9876500013']]) for (const [name, vp] of [['desktop', { width: 1440, height: 1024 }], ['mobile', { width: 390, height: 844 }]]) {
    const ctx = await b.newContext({ viewport: vp }); const p = await ctx.newPage();
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await signIn(p, mobile);
    await p.screenshot({ path: `${out}/T1-${who}-${name}.png`, fullPage: true });
    if (name === 'mobile') {
      await p.getByRole('button', { name: 'More' }).click(); await p.getByRole('dialog', { name: 'More' }).waitFor();
      await p.screenshot({ path: `${out}/T1-${who}-more.png` });
      await p.getByRole('dialog').getByRole('button', { name: 'Sign out' }).click();
    } else { await p.locator('[data-profile-trigger]:visible').click(); await p.getByRole('menu', { name: 'Account' }).getByRole('menuitem', { name: 'Sign out' }).click(); }
    await p.waitForURL('**/sign-in');
    await p.goto('http://localhost:3000/dashboard'); await p.waitForURL('**/sign-in'); // session revoked
    console.log(who, name, 'OK', errs.length ? 'ERRORS: ' + errs.join(' | ') : 'no page errors');
    await ctx.close();
  }
  await b.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
