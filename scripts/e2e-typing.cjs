// Typing inside dialogs, key by key (fill() hides focus loss). Every character must land in the same field.
const { chromium } = require('playwright');
const B = 'http://localhost:3000';
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } }); const p = await ctx.newPage();
  await p.goto(`${B}/sign-in`); await p.fill('#mobile', '9876500011'); await p.getByRole('button', { name: 'Send code' }).click(); await p.waitForURL('**/verify-otp**');
  await p.getByLabel('Verification code').fill('1234'); await p.getByRole('button', { name: 'Verify and continue' }).click(); await p.waitForURL('**/dashboard');
  let bad = 0;
  const check = async (label, sel) => {
    const el = p.locator(sel).first(); await el.click(); await el.fill('');
    await p.keyboard.type('Typed without clicking', { delay: 40 });
    const v = await el.inputValue();
    const ok = v === 'Typed without clicking'; if (!ok) bad++;
    console.log(ok ? 'OK  ' : 'FAIL', label, JSON.stringify(v));
  };
  await p.goto(`${B}/visitors`); await p.getByRole('button', { name: 'Invite visitor' }).click(); await p.getByRole('dialog').waitFor();
  await check('visitor invite: name', '#v-name');
  await p.keyboard.press('Escape');
  await p.goto(`${B}/profile/credentials`);
  const add = p.getByRole('button', { name: /Add/ }).first();
  if (await add.count()) { await add.click(); const d = p.getByRole('dialog'); if (await d.count()) await check('credentials dialog: first field', '[role=dialog] input[type=text], [role=dialog] input:not([type])'); }
  await b.close();
  if (bad) { console.log('TYPING FAIL', bad); process.exit(1); } console.log('TYPING PASS');
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
