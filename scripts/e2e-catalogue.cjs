// Catalogue H1–H4 end to end + Passport privacy. Needs members 9876500011 (with a business — run e2e-business first) and 9876500013.
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const B = 'http://localhost:3000';
const ok = (c, m) => { if (!c) throw new Error(m); };
(async () => {
  if (process.env.APP_ENV === 'production') throw new Error('refusing to run against production');
  const out = process.argv[2] || '.';
  const db = new PrismaClient();
  const owner = await db.member.findUnique({ where: { mobile: '9876500011' } });
  const biz = await db.business.findFirst({ where: { memberId: owner.id, archivedAt: null }, orderBy: { primary: 'desc' } });
  ok(biz, 'no business — run scripts/e2e-business.cjs first');
  await db.catalogueItem.deleteMany({ where: { businessId: biz.id } });
  const d = JSON.parse(biz.data); delete d.catalogueGroups;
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
  const C = `${B}/businesses/${biz.id}/catalogue`;
  const drawer = () => p.getByRole('dialog', { name: /product/ });

  await p.goto(C); await p.getByText('No products yet').waitFor(); await shot('H1-empty');
  // H4 groups
  await p.getByRole('link', { name: 'Manage groups' }).click(); await p.waitForURL('**/manage');
  for (const g of ['Pickles', 'Podis']) { await p.getByRole('button', { name: 'Add group' }).click(); await p.fill('#new-group', g); await p.getByRole('button', { name: 'Add', exact: true }).click(); }
  await p.getByRole('button', { name: 'Save', exact: true }).click(); await p.waitForURL(C);

  // H2 product drawer
  await p.getByRole('button', { name: 'Add product' }).first().click(); await drawer().waitFor();
  await drawer().getByRole('button', { name: 'Save' }).click(); await drawer().getByText('Enter the product name.').first().waitFor();
  await p.fill('#name', 'Gongura pickle'); await p.selectOption('#group', 'Pickles'); await p.selectOption('#unit', 'Jar');
  await drawer().getByRole('button', { name: 'Price range' }).click(); await p.fill('#priceFrom', '180'); await p.fill('#priceTo', '120');
  await drawer().getByRole('button', { name: 'Save' }).click(); await drawer().getByText('The highest price must be more').first().waitFor();
  ok(await p.inputValue('#name') === 'Gongura pickle', 'name lost after validation error');
  await p.fill('#priceTo', '340');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  await p.getByLabel('Add photo').setInputFiles({ name: 'g.png', mimeType: 'image/png', buffer: png }); await drawer().getByAltText('Cover photo').waitFor();
  await drawer().getByText('Feature on my Passport').click(); await shot('H2-drawer');
  await drawer().getByRole('button', { name: 'Save' }).click(); await drawer().waitFor({ state: 'detached' });
  await p.getByRole('cell', { name: '₹180 – ₹340' }).waitFor();

  const addProduct = async (name, group, price, vis) => {
    await p.getByRole('button', { name: 'Add product' }).first().click(); await drawer().waitFor();
    await p.fill('#name', name); if (group) await p.selectOption('#group', group); await p.fill('#priceAmount', price);
    if (vis) { await drawer().getByRole('button', { name: /^Public/ }).first().click(); await p.getByRole('menuitemradio', { name: new RegExp(vis) }).click(); }
    await drawer().getByRole('button', { name: 'Save' }).click(); await drawer().waitFor({ state: 'detached' });
    await p.getByText(name, { exact: true }).first().waitFor();
  };
  await addProduct('Kandi podi', 'Podis', '140');
  await addProduct('Secret recipe', 'Pickles', '999', 'Private');
  await p.getByRole('cell', { name: '₹140' }).waitFor(); await shot('H1-desktop');

  // Edit prefill + move down + feature toggle + group filter
  await p.getByRole('button', { name: /Gongura pickle/ }).first().click(); await drawer().waitFor();
  { const pf = await p.inputValue('#priceFrom').catch(() => 'n/a'), gr = await p.inputValue('#group'), nm = await p.inputValue('#name'); ok(pf === '180' && gr === 'Pickles', `drawer not prefilled: ${nm} ${pf} ${gr}`); }
  await drawer().getByRole('button', { name: 'Cancel' }).click();
  await p.getByRole('button', { name: 'More actions for Gongura pickle' }).click(); await p.getByRole('button', { name: 'Move down' }).click();
  await p.getByRole('dialog').waitFor({ state: 'detached' });
  await p.waitForFunction(() => [...document.querySelectorAll('tbody tr')].map((r) => r.textContent).findIndex((t) => t.includes('Kandi')) === 0);
  await p.getByRole('button', { name: 'Feature Kandi podi on Passport' }).click(); await p.getByRole('button', { name: 'Remove Kandi podi on Passport' }).waitFor();
  await p.getByRole('button', { name: 'Podis', exact: true }).click(); ok(await p.locator('tbody tr').count() === 1, 'group filter');
  await p.getByRole('button', { name: 'All groups' }).click();
  console.log('products OK');

  // H3 service
  await p.getByRole('link', { name: /Services \(0\)/ }).click(); await p.getByText('No services yet').waitFor();
  await p.getByRole('link', { name: 'Add service' }).first().click(); await p.waitForURL('**/service/new');
  await p.getByRole('button', { name: 'Save', exact: true }).click(); await p.getByText('Choose a category.').first().waitFor();
  await p.fill('#name', 'Pickle-making workshop'); await p.selectOption('#category', 'Training'); await p.fill('#shortDesc', '3-hour hands-on session for groups of up to 10.');
  await p.selectOption('#duration', '3 hours'); await p.getByRole('button', { name: 'Per person' }).click(); await p.fill('#priceAmount', '600');
  await p.selectOption('#serviceArea', { index: 1 }); await shot('H3-desktop');
  await p.getByRole('button', { name: 'Save', exact: true }).click(); await p.waitForURL('**/catalogue?tab=services');
  await p.getByText('₹600 per person').first().waitFor();
  console.log('services OK');

  // Passport privacy
  const anon = (await b.newContext()).request;
  const slug = (await (await ctx.request.get(`${B}/api/passport/me`)).json()).hub.view.slug;
  const pub = await (await anon.get(`${B}/api/passport/${slug}`)).json();
  const names = pub.view.catalogue.items.map((i) => i.name);
  ok(names[0] === 'Kandi podi' && names.includes('Gongura pickle'), 'catalogue order/featured: ' + names);
  ok(!JSON.stringify(pub).includes('Secret recipe') && !JSON.stringify(pub).includes('999'), 'private item leaked');
  ok(pub.view.services.items.some((s) => s.name === 'Pickle-making workshop'), 'service missing');
  console.log('passport OK');

  // H4 move between groups, delete
  await p.goto(`${C}/manage`);
  await p.getByRole('button', { name: 'More actions for Kandi podi' }).click(); await p.getByRole('button', { name: 'Move to Pickles' }).click();
  await shot('H4-desktop');
  await p.getByRole('button', { name: 'Save', exact: true }).click(); await p.waitForURL(C);
  const kandi = await db.catalogueItem.findFirst({ where: { businessId: biz.id, name: 'Kandi podi' } }); ok(kandi.groupName === 'Pickles', 'group move not saved');
  await p.getByRole('button', { name: 'More actions for Secret recipe' }).click(); await p.getByRole('button', { name: 'Delete' }).click();
  await p.getByRole('alertdialog').getByRole('button', { name: 'Delete', exact: true }).click();
  await p.waitForFunction(() => !document.body.innerText.includes('Secret recipe'));
  console.log('manage / delete OK');

  // Ownership
  const other = await signIn('9876500013', { width: 1280, height: 900 });
  ok((await other.p.goto(C)).status() === 404, 'other member opened catalogue');
  ok((await other.p.goto(`/api/media/${JSON.parse((await db.catalogueItem.findFirst({ where: { businessId: biz.id, name: 'Gongura pickle' } })).data).photos[0]}`.replace(/^/, B))).status() === 404, 'other member read photo');
  await other.ctx.close();

  // Mobile
  const m = await signIn('9876500011', { width: 390, height: 844 });
  for (const [n, path] of [['H1-mobile', ''], ['H3-mobile', '/service/new'], ['H4-mobile', '/manage'], ['H1-services-mobile', '?tab=services']]) {
    await m.p.goto(C + path); await m.p.waitForLoadState('networkidle');
    const sw = await m.p.evaluate(() => document.documentElement.scrollWidth); ok(sw <= 390, `${n} horizontal scroll ${sw}`);
    await m.p.screenshot({ path: `${out}/${n}.png`, fullPage: true });
  }
  await m.p.goto(C); await m.p.getByRole('button', { name: /Gongura pickle/ }).first().click(); await m.p.getByRole('dialog', { name: /product/ }).waitFor();
  await m.p.screenshot({ path: `${out}/H2-mobile.png` });
  console.log('mobile OK', [...errs, ...m.errs].length ? 'ERRORS: ' + [...errs, ...m.errs].join(' | ') : 'no page errors');
  await b.close(); await db.$disconnect();
})().catch(async e => { console.error('FAIL', e.message.split('\n')[0]); try { await global.__p?.screenshot({ path: (process.argv[2] || '.') + '/FAIL.png', fullPage: true }); } catch {} process.exit(1); });
