// Business builder G0–G6 end to end + Passport integration + ownership. Needs members 9876500011 and 9876500013.
// Resets 9876500011's businesses first (dev DB only).
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const B = 'http://localhost:3000';
const ok = (c, m) => { if (!c) throw new Error(m); };
(async () => {
  if (process.env.APP_ENV === 'production') throw new Error('refusing to run against production');
  const out = process.argv[2] || '.';
  const db = new PrismaClient();
  const owner = await db.member.findUnique({ where: { mobile: '9876500011' } });
  await db.business.deleteMany({ where: { memberId: owner.id } });
  await db.otp.deleteMany({ where: { mobile: { in: ['9876500011', '9876500013'] } } }); // dev OTP rate limit between runs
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
  const shot = (n) => p.screenshot({ path: `${out}/${n}.png`, fullPage: true });
  const save = () => p.getByRole('button', { name: 'Save', exact: true }).click();

  await p.goto(`${B}/businesses`); await p.getByText('Add your first business').waitFor(); await shot('G0-empty-desktop');
  await p.getByRole('link', { name: 'Add a business' }).first().click(); await p.waitForURL('**/businesses/new');
  await save(); await p.getByText('Enter the business name').waitFor();
  await p.fill('#name', 'Sri Lakshmi Home Foods'); await p.getByText('Makes products').click(); await shot('G1-desktop');
  await save(); await p.waitForURL('**/identity?setup=1');

  await p.fill('#brand', "Lakshmi's Kitchen"); await p.fill('#website', 'not a site'); await save();
  await p.getByText('Enter a website address').first().waitFor();
  ok(await p.inputValue('#brand') === "Lakshmi's Kitchen", 'brand lost after validation error');
  await p.fill('#website', 'lakshmiskitchen.example.in'); await p.fill('#email', 'orders@lakshmiskitchen.example.in');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  await p.getByLabel('Logo', { exact: true }).setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: png });
  await p.getByText('logo.png').waitFor();
  await p.selectOption('#established', '2019'); await p.selectOption('#teamSize', '1–5 people'); await shot('G2-desktop');
  await save(); await p.waitForURL('**/category?setup=1');

  await p.fill('#cat-q', 'pickle'); await p.getByRole('button', { name: /Pickles & condiments/ }).first().click();
  await p.fill('#cat-q', 'spice'); await p.getByRole('button', { name: /Spices & masalas/ }).first().click(); await shot('G3-desktop');
  await save(); await p.waitForURL('**/constitution?setup=1');
  await p.getByText('Proprietorship', { exact: true }).click(); await shot('G4-desktop');
  await save(); await p.waitForURL('**/registrations?setup=1');

  await p.getByText('Shown for a proprietorship in food processing').waitFor();
  const table = p.locator('table');
  await table.getByRole('button', { name: 'Add FSSAI licence' }).click();
  await p.fill('#reg-number', '12345'); await p.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  await p.getByText("doesn't look like a valid FSSAI").waitFor();
  await p.fill('#reg-number', '13620000000408');
  await p.getByRole('dialog').getByRole('button', { name: /Private/ }).click(); await p.getByRole('menuitemradio', { name: /Public/ }).click();
  await p.getByRole('dialog').getByRole('button', { name: 'Save' }).click(); await table.getByText('1362•••••••408').waitFor();
  await table.getByRole('button', { name: 'Add PAN (business)' }).click(); await p.fill('#reg-number', 'aaapl1234f');
  await p.getByRole('dialog').getByRole('button', { name: 'Save' }).click(); await table.getByText('•••••1234F').waitFor(); await p.getByRole('dialog').waitFor({ state: 'detached' });
  ok(!(await p.content()).includes('13620000000408'), 'plain FSSAI number in page'); { const c = await p.content(); const i = c.indexOf('AAAPL1234F'); ok(i < 0, 'plain PAN in page: ' + c.slice(Math.max(0, i - 300), i + 50)); }
  await shot('G5-desktop');
  await save(); await p.waitForURL('**/description?setup=1');

  // Description is optional: the page saves empty, but we fill it here to reach 100% later.
  await p.fill('#shortDesc', 'Homemade Andhra pickles and podis, made in small batches.');
  await p.fill('#fullDesc', 'Started in 2019 from our home kitchen. We make 12 traditional pickles and podis using family recipes.'); await shot('G6-desktop');
  await save(); await p.waitForURL('**/onboarding/presence'); // setup continues to the next journey step
  await p.goto(`${B}/businesses`);
  await p.getByText('100% complete').waitFor(); await p.getByText('Primary', { exact: true }).waitFor(); await shot('G0-desktop');
  console.log('G0–G6 flow OK');

  // Encrypted at rest
  const row = await db.business.findFirst({ where: { memberId: owner.id } });
  ok(!row.data.includes('13620000000408') && !row.data.includes('AAAPL1234F'), 'registration stored in plain text');

  // Passport: public sees enterprise + FSSAI masked, never PAN/email
  const anon = (await b.newContext()).request;
  const slug = (await (await ctx.request.get(`${B}/api/passport/me`)).json()).hub.view.slug;
  let pub = await (await anon.get(`${B}/api/passport/${slug}`)).text();
  ok(pub.includes('Sri Lakshmi Home Foods') && pub.includes('1362•••••••408'), 'enterprise missing from public Passport');
  ok(!pub.includes('1234F') && !pub.includes('orders@') && !pub.includes('13620000000408'), 'Passport leaked protected business data');

  // Visibility → members only, archive, restore
  await p.getByRole('button', { name: 'More actions for Sri Lakshmi Home Foods' }).click();
  await p.getByRole('button', { name: /show to BECCI members only/ }).click(); await p.getByRole('dialog').waitFor({ state: 'detached' }); await p.getByText('BECCI members only', { exact: true }).waitFor();
  pub = await (await anon.get(`${B}/api/passport/${slug}`)).text(); ok(!pub.includes('Sri Lakshmi'), 'members-only business shown publicly');
  await p.getByRole('button', { name: 'More actions for Sri Lakshmi Home Foods' }).click();
  await p.getByRole('button', { name: /make public/ }).click(); await p.getByRole('dialog').waitFor({ state: 'detached' }); await p.getByText('Public', { exact: true }).first().waitFor();
  await p.getByRole('button', { name: 'More actions for Sri Lakshmi Home Foods' }).click();
  await p.getByRole('button', { name: /Archive \(nothing is deleted\)/ }).click(); await p.getByRole('button', { name: 'Archive', exact: true }).click();
  await p.getByText('Archived', { exact: true }).first().waitFor();
  await p.getByRole('button', { name: 'More actions for Sri Lakshmi Home Foods' }).click(); await p.getByRole('button', { name: 'Restore business' }).click();
  await p.getByText('100% complete').waitFor();
  console.log('Passport / visibility / archive OK');

  // Ownership: another member gets 404
  const other = await signIn('9876500013', { width: 1440, height: 900 });
  const r = await other.p.goto(`${B}/businesses/${row.id}/identity`); ok(r.status() === 404, 'other member could open business: ' + r.status());
  await other.ctx.close();

  // Mobile
  const m = await signIn('9876500011', { width: 390, height: 844 });
  for (const [n, path] of [['G0-mobile', '/businesses'], ['G1-mobile', '/businesses/new'], ['G5-mobile', `/businesses/${row.id}/registrations`], ['G2-mobile', `/businesses/${row.id}/identity`]]) {
    await m.p.goto(B + path); await m.p.waitForLoadState('networkidle');
    const sw = await m.p.evaluate(() => document.documentElement.scrollWidth); ok(sw <= 390, `${n} horizontal scroll ${sw}`);
    await m.p.screenshot({ path: `${out}/${n}.png`, fullPage: true });
  }
  await m.p.goto(`${B}/businesses`); await m.p.getByRole('button', { name: /More actions/ }).click(); await m.p.getByRole('dialog').waitFor();
  await m.p.screenshot({ path: `${out}/G0-sheet-mobile.png` });
  console.log('mobile OK', [...errs, ...m.errs].length ? 'ERRORS: ' + [...errs, ...m.errs].join(' | ') : 'no page errors');
  await b.close(); await db.$disconnect();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
