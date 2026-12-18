// Operating hours (J1) + Locations & service area (K1/K2) end to end + Passport privacy.
// Needs members 9876500011 (with a business — run e2e-business first) and 9876500013.
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const B = 'http://localhost:3000';
const ok = (c, m) => { if (!c) throw new Error(m); };

(async () => {
  if (process.env.APP_ENV === 'production') throw new Error('refusing to run against production');
  const out = process.argv[2] || '.';
  const db = new PrismaClient();
  const owner = await db.member.findUnique({ where: { mobile: '9876500011' } });
  const biz = owner && await db.business.findFirst({ where: { memberId: owner.id, archivedAt: null }, orderBy: { primary: 'desc' } });
  ok(biz, 'no business — run scripts/e2e-business.cjs first');
  const d = JSON.parse(biz.data); delete d.hours; delete d.locations; delete d.serviceArea;
  await db.business.update({ where: { id: biz.id }, data: { data: JSON.stringify(d), visibility: 'public' } });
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
  const shot = (n) => p.screenshot({ path: `${out}/${n}.png`, fullPage: true });
  const H = `${B}/businesses/${biz.id}/hours`;
  const L = `${B}/businesses/${biz.id}/locations`;

  // J1 Operating hours: validation error, then valid save with closure
  await p.goto(H); await p.waitForLoadState('networkidle');
  await p.getByLabel('Monday opening time 1').fill('19:00');
  await p.getByLabel('Monday closing time 1').fill('09:00');
  await p.getByRole('button', { name: 'Save', exact: true }).click();
  await p.getByText('On Monday, the closing time must be after the opening time.').first().waitFor();

  await p.getByLabel('Monday opening time 1').fill('09:30');
  await p.getByLabel('Monday closing time 1').fill('18:30');
  await p.getByRole('button', { name: 'Copy Monday to Tue–Fri' }).click();
  await p.fill('#hoursNote', 'Lunch break 1–2 pm');
  await p.getByRole('button', { name: 'Add closure' }).click();
  await p.fill('#closure-date-0', '2099-08-15');
  await p.fill('#closure-label-0', 'Independence Day');
  await p.getByRole('button', { name: 'Save', exact: true }).click();
  await p.getByText('Operating hours saved').waitFor();
  await shot('J1-desktop');
  console.log('hours OK');

  // K1 Locations: add public shop, home-based (address stripped), and members-only warehouse
  await p.goto(L); await p.waitForLoadState('networkidle');
  await p.getByRole('button', { name: 'Add location' }).click();
  const dlg = () => p.getByRole('dialog');
  await dlg().waitFor();
  await p.fill('#loc-name', 'Begumpet Shop');
  await p.fill('#loc-line1', 'Plot 12, Prakash Nagar');
  await p.fill('#loc-area', 'Begumpet');
  await p.fill('#loc-city', 'Hyderabad');
  await p.selectOption('#loc-state', 'Telangana'); await p.selectOption('#loc-district', 'Hyderabad');
  await p.fill('#loc-pin', '500016');
  await dlg().getByRole('button', { name: 'Save location' }).click();
  await dlg().waitFor({ state: 'detached' });
  await p.getByText('Begumpet Shop · Begumpet, Hyderabad').waitFor();

  // Add home-based location (no street/PIN asked)
  await p.getByRole('button', { name: 'Add location' }).click();
  await dlg().waitFor();
  await p.selectOption('#loc-kind', 'home');
  await p.getByText('Home address stays private').waitFor();
  await p.selectOption('#loc-state', 'Telangana'); await p.selectOption('#loc-district', 'Hyderabad');
  await dlg().getByRole('button', { name: 'Save location' }).click();
  await dlg().waitFor({ state: 'detached' });
  await p.getByText('Home-based business · Hyderabad, Telangana').waitFor();

  // Add members-only warehouse
  await p.getByRole('button', { name: 'Add location' }).click();
  await dlg().waitFor();
  await p.selectOption('#loc-kind', 'warehouse');
  await p.fill('#loc-name', 'Jeedimetla Godown');
  await p.fill('#loc-line1', 'Plot 88, IDA');
  await p.fill('#loc-city', 'Hyderabad');
  await p.selectOption('#loc-state', 'Telangana'); await p.selectOption('#loc-district', 'Medchal–Malkajgiri');
  await dlg().getByRole('button', { name: /^Public/ }).first().click();
  await p.getByRole('menuitemradio', { name: /BECCI members/ }).click();
  await dlg().getByRole('button', { name: 'Save location' }).click();
  await dlg().waitFor({ state: 'detached' });
  await p.getByText('Jeedimetla Godown').first().waitFor();

  // K2 Service area: Whole state (Telangana) + delivery
  await p.getByLabel(/Whole state/).click({ force: true });
  await p.getByRole('button', { name: 'Telangana', exact: true }).click();
  await p.getByLabel('We also deliver or travel to customers').click({ force: true });
  await p.getByRole('button', { name: 'Save', exact: true }).click();
  await p.getByText('Service area saved').waitFor();
  await shot('K1-K2-desktop');
  console.log('locations & service area OK');

  // Completion sections updated
  await p.goto(`${B}/profile/completion`);
  await p.getByText('Operating hours').first().waitFor();
  await p.getByText('Locations').first().waitFor();
  console.log('completion OK');

  // Passport privacy: public vs member vs other member 404
  const anon = (await b.newContext()).request;
  const slug = (await (await ctx.request.get(`${B}/api/passport/me`)).json()).hub.view.slug;
  const pub = await (await anon.get(`${B}/api/passport/${slug}`)).json();
  ok(pub.view.hours.lines.some((l) => l.includes('Mon – Fri · 9:30 am – 6:30 pm')), 'hours missing from Passport');
  ok(pub.view.hours.serviceArea === 'Across Telangana · Delivers or travels to customers', 'serviceArea mismatch: ' + pub.view.hours.serviceArea);
  ok(pub.view.locations.lines.includes('Begumpet Shop · Begumpet, Hyderabad'), 'shop missing from Passport');
  ok(pub.view.locations.lines.includes('Home-based business · Hyderabad, Telangana'), 'home location missing');
  ok(!JSON.stringify(pub).includes('Jeedimetla Godown'), 'members-only location leaked publicly');
  ok(!JSON.stringify(pub).includes('Plot 12'), 'street address leaked when show=area');

  const other = await signIn('9876500013', { width: 1280, height: 900 });
  const mem = await (await other.ctx.request.get(`${B}/api/passport/${slug}`)).json();
  ok(mem.view.locations.lines.some((l) => l.includes('Jeedimetla Godown')), 'member should see members-only location');
  ok((await other.p.goto(H)).status() === 404, 'other member opened hours');
  ok((await other.p.goto(L)).status() === 404, 'other member opened locations');
  await other.ctx.close();
  console.log('passport & ownership OK');

  // Mobile 390px check
  const m = await signIn('9876500011', { width: 390, height: 844 });
  for (const [n, url] of [['J1-mobile', H], ['K1-K2-mobile', L]]) {
    await m.p.goto(url); await m.p.waitForLoadState('networkidle');
    const sw = await m.p.evaluate(() => document.documentElement.scrollWidth);
    ok(sw <= 390, `${n} horizontal scroll ${sw}`);
    await m.p.screenshot({ path: `${out}/${n}.png`, fullPage: true });
  }
  console.log('mobile OK', [...errs, ...m.errs].length ? 'ERRORS: ' + [...errs, ...m.errs].join(' | ') : 'no page errors');
  await b.close(); await db.$disconnect();
})().catch(async e => {
  console.error('FAIL', e.message.split('\n')[0]);
  try { await global.__p?.screenshot({ path: (process.argv[2] || '.') + '/FAIL.png', fullPage: true }); } catch {}
  process.exit(1);
});
