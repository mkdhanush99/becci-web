// T2/T3/T4/R0: completion, notifications, settings (email, communication, devices, mobile change via OTP,
// data download, deactivate request), verification. Uses member 9876500011; restores its mobile at the end.
const { chromium } = require('playwright');
(async () => {
  const out = process.argv[2] || '.';
  const b = await chromium.launch();
  const BASE = 'http://localhost:3000';
  const signIn = async (p, mobile) => {
    await p.goto(`${BASE}/sign-in`); await p.fill('#mobile', mobile);
    await p.getByRole('button', { name: 'Send code' }).click(); await p.waitForURL('**/verify-otp**');
    await p.getByLabel('Verification code').fill('1234'); await p.getByRole('button', { name: 'Verify and continue' }).click();
    await p.waitForURL('**/dashboard');
  };
  // A mobile or email change first asks for a code to the number on the account (good for 15 minutes, on that number only).
  const itIsMe = async (p) => {
    if (await p.locator('#mobile, #email').count()) return;
    await p.getByRole('button', { name: 'Send code' }).click(); await p.waitForURL('**confirm=1');
    await p.getByLabel('Verification code').fill('1234'); await p.getByRole('button', { name: 'Confirm it is me' }).click();
  };
  const changeMobile = async (p, to) => {
    await go(p, `${BASE}/settings/mobile`); await itIsMe(p); await p.fill('#mobile', to);
    await p.getByRole('button', { name: 'Send code' }).click(); await p.waitForURL('**step=code');
    await p.getByLabel('Verification code').fill('1234'); await p.getByRole('button', { name: 'Confirm new number' }).click();
    await p.waitForURL('**/settings?done=mobile');
  };
  const errs = [];
  const go = async (p, url) => { await p.waitForLoadState('networkidle').catch(() => {}); try { await p.goto(url); } catch { await p.waitForTimeout(500); await p.goto(url); } };
  // second device so devices page has something to revoke
  const other = await (await b.newContext({ userAgent: 'Mozilla/5.0 (Linux; Android 14) Chrome/120' })).newPage();
  await signIn(other, '9876500011');
  for (const [name, vp] of [['desktop', { width: 1440, height: 1024 }], ['mobile', { width: 390, height: 844 }]]) {
    const p = await (await b.newContext({ viewport: vp })).newPage(); p.on('pageerror', e => errs.push(e.message));
    await signIn(p, '9876500011');
    for (const [path, shot] of [['/profile/completion', 'T2'], ['/notifications', 'T3'], ['/settings', 'T4'], ['/verification', 'R0']]) {
      await go(p, BASE + path); await p.screenshot({ path: `${out}/${shot}-${name}.png`, fullPage: true });
    }
    if (name === 'desktop') {
      await go(p, `${BASE}/settings/email`); await itIsMe(p); await p.fill('#email', 'bad@x'); await p.getByRole('button', { name: 'Save', exact: true }).click();
      await p.getByText('Enter an email address like').first().waitFor();
      await p.fill('#email', `lakshmi.${Date.now()}@example.in`); await p.getByRole('button', { name: 'Save', exact: true }).click(); await p.waitForURL('**done=email');
      await go(p, `${BASE}/settings/communication`); if (!(await p.getByRole('switch', { name: 'BECCI programme updates by SMS' }).isChecked())) await p.getByText('BECCI programme updates by SMS').click(); await p.getByRole('button', { name: 'Save', exact: true }).click(); await p.waitForURL('**done=communication'); await p.getByText('On', { exact: true }).waitFor();
      await go(p, `${BASE}/settings/devices`); await p.screenshot({ path: `${out}/T4-devices.png`, fullPage: true });
      await p.getByRole('button', { name: 'Sign out everywhere else' }).click(); await p.waitForTimeout(800);
      await other.goto(`${BASE}/dashboard`); await other.waitForURL('**/sign-in'); // other device signed out
      const dl = p.waitForEvent('download'); await go(p, `${BASE}/settings`); await p.getByText('Download my data').click();
      const file = await (await dl).path(); const json = JSON.parse(require('fs').readFileSync(file, 'utf8'));
      if (!json.account || json.account.mobile !== '9876500011') throw new Error('export wrong');
      await changeMobile(p, '9876500099'); await changeMobile(p, '9876500011'); // change and restore
      await go(p, `${BASE}/settings`); const already = await p.getByText('In review').isVisible();
      if (!already) { await go(p, `${BASE}/settings/delete`); await p.getByRole('button', { name: 'Send request' }).click();
      await p.getByText('Confirm that you understand').waitFor();
      await p.getByText('I understand BECCI reviews').click(); await p.getByRole('button', { name: 'Send request' }).click();
      await p.waitForURL('**done=request'); }
      await p.getByText('In review').waitFor();
      await p.screenshot({ path: `${out}/T4-after.png`, fullPage: true });
    }
    console.log(name, 'OK');
  }
  console.log(errs.length ? 'ERRORS: ' + errs.join(' | ') : 'no page errors');
  await b.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
