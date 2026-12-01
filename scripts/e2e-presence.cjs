// N1 digital presence + O1–O4 networking end to end, with Passport privacy. Needs 9876500011 (with a business — run e2e-business first) and 9876500013.
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const B = 'http://localhost:3000';
const ok = (c, m) => { if (!c) throw new Error(m); };
(async () => {
  if (process.env.APP_ENV === 'production') throw new Error('refusing to run against production');
  const out = process.argv[2] || '.';
  const db = new PrismaClient();
  const owner = await db.member.findUnique({ where: { mobile: '9876500011' } });
  const data = JSON.parse(owner.data); delete data.bdp.presence; delete data.bdp.networking; delete data.bdp.credentials;
  await db.member.update({ where: { id: owner.id }, data: { data: JSON.stringify(data) } });
  const biz = await db.business.findFirst({ where: { memberId: owner.id, archivedAt: null }, orderBy: { primary: 'desc' } });
  ok(biz, 'no business — run scripts/e2e-business.cjs first');
  await db.business.update({ where: { id: biz.id }, data: { visibility: 'public', primary: true } });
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
  const dlg = () => p.getByRole('dialog', { name: /link/i });

  await p.getByRole('link', { name: 'Digital presence' }).first().click(); await p.waitForURL('**/presence');
  await p.getByText(`Belongs to: ${biz.name}`).first().waitFor(); await p.getByText('Not added').first().waitFor();
  const add = async (platform, value, owner, expectError) => {
    await p.getByRole('button', { name: 'Add link' }).first().click(); await dlg().waitFor();
    await p.selectOption('#platform', platform); await p.fill('#value', value); await p.selectOption('#belongsTo', owner);
    await dlg().getByRole('button', { name: 'Add link' }).click();
    if (expectError) { await dlg().getByText(expectError).first().waitFor(); return; }
    await dlg().waitFor({ state: 'detached' });
  };
  await add('facebook', 'facebok.com/lakshmiskitchen', biz.id, "doesn't look like a valid link");
  await p.fill('#value', 'facebook.com/lakshmiskitchen'); await dlg().getByRole('button', { name: 'Add link' }).click(); await dlg().waitFor({ state: 'detached' });
  await p.getByText('facebook.com/lakshmiskitchen').waitFor();
  await add('whatsapp', '98480 12345', biz.id); await p.getByText('+91 98480 •••45').waitFor();
  await add('linkedin', 'https://www.linkedin.com/in/sample-lakshmi/', 'me'); await p.getByText('linkedin.com/in/sample-lakshmi').waitFor();
  ok(!(await p.content()).includes('9848012345'), 'full WhatsApp number in page');
  const liRow = p.locator('li', { hasText: 'linkedin.com/in/sample-lakshmi' });
  await liRow.getByRole('button', { name: /^Public/ }).click(); await p.getByRole('menuitemradio', { name: /BECCI members/ }).click();
  await liRow.getByRole('button', { name: /BECCI members/ }).waitFor();
  await shot('N1-desktop');
  console.log('presence OK');

  const anon = (await b.newContext()).request;
  const slug = (await (await ctx.request.get(`${B}/api/passport/me`)).json()).hub.view.slug;
  let pub = await (await anon.get(`${B}/api/passport/${slug}`)).json();
  const labels = (pub.view.presence?.links ?? []).map((l) => l.label);
  ok(labels.includes('Facebook') && !labels.includes('LinkedIn'), 'public presence: ' + labels);
  ok(!JSON.stringify(pub).includes('wa.me'), 'contact-on-request WhatsApp on public Passport');
  const other = await signIn('9876500013', { width: 1280, height: 900 });
  const mem = await (await other.ctx.request.get(`${B}/api/passport/${slug}`)).json();
  ok(mem.view.presence.links.some((l) => l.label === 'LinkedIn'), 'member should see LinkedIn');
  await other.ctx.close();

  await p.locator('li', { hasText: 'facebook.com/lakshmiskitchen' }).getByRole('button', { name: /More actions/ }).click();
  await p.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
  await p.waitForFunction(() => !document.body.innerText.includes('facebook.com/lakshmiskitchen'));
  console.log('presence passport OK');

  // Networking O1–O4
  await p.getByRole('link', { name: 'Networking' }).first().click(); await p.waitForURL('**/networking');
  for (const c of ['Products', 'Training']) await p.getByRole('region', { name: 'What I offer' }).getByRole('button', { name: c, exact: true }).click();
  await p.getByRole('region', { name: 'What I seek' }).getByRole('button', { name: 'Distributors', exact: true }).click();
  await p.getByRole('button', { name: 'Save', exact: true }).click(); await p.getByText('Saved', { exact: true }).waitFor();
  await shot('O1-desktop');
  await p.getByRole('link', { name: /What are you open to/ }).click(); await p.waitForURL('**/availability');
  await p.getByRole('button', { name: 'Accepting orders' }).click(); await shot('O3-desktop');
  await p.getByRole('button', { name: 'Save', exact: true }).click(); await p.waitForURL(`${B}/networking`);
  await p.getByText('Accepting orders').first().waitFor();
  await p.getByRole('link', { name: /Where and who/ }).click(); await p.waitForURL('**/scope');
  await p.getByText('South India').click(); await shot('O4-desktop');
  await p.getByRole('button', { name: 'Save', exact: true }).click(); await p.waitForURL(`${B}/networking`);
  pub = await (await anon.get(`${B}/api/passport/${slug}`)).json();
  ok(JSON.stringify(pub.view.networking.offer) === '["Products","Training"]', 'offer ' + JSON.stringify(pub.view.networking));
  ok(pub.view.networking.seek.length === 0, 'members-only seek shown publicly');
  ok(pub.view.networking.availability === 'Accepting orders · South India', 'availability ' + pub.view.networking.availability);
  console.log('networking OK');

  // M1 credentials
  await p.goto(`${B}/profile/credentials`); await p.getByText('No credentials yet').waitFor();
  await p.getByRole('button', { name: 'Add credential' }).click(); await p.getByRole('dialog').getByRole('button', { name: 'Add' }).click();
  await p.getByText('at least 3 characters').first().waitFor();
  await p.fill('#cred-title', 'FSSAI hygiene training certificate'); await p.fill('#cred-issuer', 'FSSAI'); await p.selectOption('#cred-year', '2024');
  await p.getByRole('dialog').getByRole('button', { name: 'Add' }).click();
  await p.getByRole('button', { name: 'Add credential' }).click(); await p.fill('#cred-title', 'Members-only award'); await p.getByRole('dialog').getByRole('button', { name: 'Add' }).click();
  await p.getByRole('dialog').waitFor({ state: 'detached' });
  const row = p.locator('div.flex.items-center.gap-2', { hasText: 'Self-declared' }).nth(1);
  await row.getByRole('button', { name: /^Public/ }).click(); await p.getByRole('menuitemradio', { name: /BECCI members/ }).click();
  await p.getByRole('button', { name: 'Save', exact: true }).click(); await p.getByText('Your credentials are up to date.').waitFor();
  await shot('M1-desktop');
  pub = await (await anon.get(`${B}/api/passport/${slug}`)).json();
  ok(JSON.stringify(pub.view.credentials.items.map((c) => c.title)) === '["FSSAI hygiene training certificate"]', 'credentials ' + JSON.stringify(pub.view.credentials));
  ok(pub.view.credentials.items[0].badge.kind === 'self-declared', 'badge');
  console.log('credentials OK');

  const m = await signIn('9876500011', { width: 390, height: 844 });
  for (const [n, path] of [['N1-mobile', '/presence'], ['O1-mobile', '/networking'], ['O3-mobile', '/networking/availability'], ['O4-mobile', '/networking/scope'], ['M1-mobile', '/profile/credentials']]) {
    await m.p.goto(B + path); await m.p.waitForLoadState('networkidle');
    const sw = await m.p.evaluate(() => document.documentElement.scrollWidth); ok(sw <= 390, `${n} horizontal scroll ${sw}`);
    await m.p.screenshot({ path: `${out}/${n}.png`, fullPage: true });
  }
  await m.p.goto(`${B}/presence`); await m.p.getByRole('button', { name: 'Add link' }).first().click(); await m.p.getByRole('dialog').waitFor();
  await m.p.screenshot({ path: `${out}/N1-add-mobile.png` });
  console.log('mobile OK', [...errs, ...m.errs].length ? 'ERRORS: ' + [...errs, ...m.errs].join(' | ') : 'no page errors');
  await b.close(); await db.$disconnect();
})().catch(async e => { console.error('FAIL', e.message.split('\n')[0]); try { await global.__p?.screenshot({ path: (process.argv[2] || '.') + '/FAIL.png', fullPage: true }); } catch {} process.exit(1); });
