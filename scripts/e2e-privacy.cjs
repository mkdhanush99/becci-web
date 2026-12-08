// P1 privacy overview + P3 profile visibility, with Passport effects. Needs 9876500011 (with a business) and 9876500013.
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const B = 'http://localhost:3000';
const ok = (c, m) => { if (!c) throw new Error(m); };
(async () => {
  if (process.env.APP_ENV === 'production') throw new Error('refusing to run against production');
  const out = process.argv[2] || '.';
  const db = new PrismaClient();
  const owner = await db.member.findUnique({ where: { mobile: '9876500011' } });
  const data = JSON.parse(owner.data); delete data.bdp.privacy;
  await db.member.update({ where: { id: owner.id }, data: { data: JSON.stringify(data) } });
  await db.passport.updateMany({ where: { memberId: owner.id }, data: { status: 'live', audience: 'public' } });
  const biz = await db.business.findFirst({ where: { memberId: owner.id, archivedAt: null, primary: true } });
  await db.business.update({ where: { id: biz.id }, data: { visibility: 'public' } });
  await db.otp.deleteMany({ where: { mobile: { in: ['9876500011', '9876500013'] } } });
  const b = await chromium.launch();
  const signIn = async (mobile, vp) => {
    const ctx = await b.newContext({ viewport: vp }); const p = await ctx.newPage();
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(`${B}/sign-in`); await p.fill('#mobile', mobile);
    await p.getByRole('button', { name: 'Send code' }).click(); await p.waitForURL('**/verify-otp**');
    await p.getByLabel('Verification code').fill('1234'); await p.getByRole('button', { name: 'Verify and continue' }).click();
    await p.waitForURL('**/dashboard'); return { ctx, p, errs };
  };
  const { ctx, p, errs } = await signIn('9876500011', { width: 1440, height: 1024 });
  global.__p = p;
  const anon = (await b.newContext()).request;
  const slug = (await (await ctx.request.get(`${B}/api/passport/me`)).json()).hub.view.slug;
  const view = async () => (await anon.get(`${B}/api/passport/${slug}`));

  // Privacy is reached from Account & privacy (My Profile & Membership) and from Settings; the Settings nav item stays lit.
  await p.goto(`${B}/profile?tab=account`); await p.getByRole('link', { name: /Privacy controls/ }).click(); await p.waitForURL('**/settings/privacy');
  ok(await p.getByRole('navigation', { name: 'Member' }).first().getByRole('link', { name: 'Settings', exact: true }).getAttribute('aria-current') === 'page', 'Settings nav not active on Privacy');
  for (const t of ['Date of birth and age', 'Parent’s name', 'Residential address', 'Community']) await p.locator('li', { hasText: t }).getByText('Never shown').waitFor();
  // Roles and headline → BECCI members; business → members only
  await p.locator('li', { hasText: 'Roles and headline' }).getByRole('button', { name: /^Public/ }).click(); await p.getByRole('menuitemradio', { name: /BECCI members/ }).click();
  await p.locator('li', { hasText: 'Business profile' }).getByRole('button', { name: /^Public/ }).click(); await p.getByRole('menuitemradio', { name: /BECCI members/ }).click();
  await p.getByRole('button', { name: 'Save', exact: true }).click(); await p.getByText('Saved', { exact: true }).waitFor();
  await p.screenshot({ path: `${out}/P1-desktop.png`, fullPage: true });
  let v = (await (await view()).json()).view;
  ok(v.person.headline === 'BECCI member' && v.person.roles.length === 0, 'headline not hidden: ' + v.person.headline);
  ok(!v.enterprise && !JSON.stringify(v).includes(biz.name), 'members-only business shown publicly');
  const row = await db.business.findUnique({ where: { id: biz.id } }); ok(row.visibility === 'members', 'business visibility not saved');
  console.log('P1 OK');

  // P3 members only → 403 for visitors; hidden → confirm → 404
  await p.getByRole('link', { name: /Whole Passport/ }).click(); await p.waitForURL('**/visibility');
  await p.getByText('BECCI members only', { exact: true }).click(); await p.getByRole('button', { name: 'Save', exact: true }).click(); await p.waitForURL(`${B}/settings/privacy`);
  ok((await view()).status() === 403, 'members-only Passport open to visitors');
  await p.getByRole('link', { name: /Whole Passport/ }).click(); await p.waitForURL('**/visibility');
  await p.getByText('Hidden', { exact: true }).click(); await p.getByRole('button', { name: 'Save', exact: true }).click();
  await p.getByRole('alertdialog').waitFor(); await p.screenshot({ path: `${out}/P3-confirm.png` });
  await p.getByRole('alertdialog').getByRole('button', { name: 'Hide Passport' }).click(); await p.waitForURL(`${B}/settings/privacy`);
  ok((await view()).status() === 404, 'hidden Passport still visible');
  await p.getByRole('link', { name: /Whole Passport/ }).click(); await p.waitForURL('**/visibility'); await p.getByText('Public', { exact: true }).click();
  await p.getByRole('button', { name: 'Save', exact: true }).click(); await p.waitForURL(`${B}/settings/privacy`);
  ok((await view()).status() === 200, 'Passport not visible again');
  console.log('P3 OK');

  // restore defaults for other tests
  await p.locator('li', { hasText: 'Roles and headline' }).getByRole('button', { name: /BECCI members/ }).click(); await p.getByRole('menuitemradio', { name: /^Public/ }).click();
  await p.locator('li', { hasText: 'Business profile' }).getByRole('button', { name: /BECCI members/ }).click(); await p.getByRole('menuitemradio', { name: /^Public/ }).click();
  await p.getByRole('button', { name: 'Save', exact: true }).click(); await p.getByText('Saved', { exact: true }).waitFor();
  v = (await (await view()).json()).view; ok(v.person.headline !== 'BECCI member', 'headline not restored');

  const m = await signIn('9876500011', { width: 390, height: 844 });
  for (const [n, path] of [['P1-mobile', '/settings/privacy'], ['P3-mobile', '/settings/privacy/visibility']]) {
    await m.p.goto(B + path); await m.p.waitForLoadState('networkidle');
    const sw = await m.p.evaluate(() => document.documentElement.scrollWidth); ok(sw <= 390, `${n} horizontal scroll ${sw}`);
    await m.p.screenshot({ path: `${out}/${n}.png`, fullPage: true });
  }
  console.log('mobile OK', [...errs, ...m.errs].length ? 'ERRORS: ' + [...errs, ...m.errs].join(' | ') : 'no page errors');
  await b.close(); await db.$disconnect();
})().catch(async e => { console.error('FAIL', e.message.split('\n')[0]); try { await global.__p?.screenshot({ path: (process.argv[2] || '.') + '/FAIL.png', fullPage: true }); } catch {} process.exit(1); });
