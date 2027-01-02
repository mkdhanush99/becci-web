// Mobile app (/m) end to end: five tabs, membership pass sheet, Discover save (server-confirmed), the four-step
// invoice flow issued against the real server action (success only after an invoice number comes back),
// reduced motion, and no horizontal overflow at 360/390/430. Also checks the website routes are untouched.
// Needs a server started with ALLOW_TEST_OTP=true and QUICK_LOGIN containing pm1|ppass1.
const { chromium, devices } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const B = 'http://localhost:3000';
const ok = (c, m) => { if (!c) throw new Error(m); };
const TABS = [['/m', 'Home'], ['/m/discover', 'Discover'], ['/m/business', 'Business'], ['/m/network', 'Network'], ['/m/profile', 'Profile']];

(async () => {
  if (process.env.APP_ENV === 'production') throw new Error('refusing to run against production');
  const db = new PrismaClient();
  const b = await chromium.launch();
  const errs = [];
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(`${B}/quick`); await p.fill('#username', 'pm1'); await p.fill('#password', 'ppass1');
  await p.getByRole('button', { name: 'Sign in' }).click(); await p.waitForURL(/dashboard/);

  // 1. Tabs: each loads, marks itself current, and has no public header/footer.
  for (const [u, label] of TABS) {
    const r = await p.goto(`${B}${u}`); ok(r.status() === 200, `${u} ${r.status()}`);
    ok(await p.locator(`.dock a[data-tab="${label}"][aria-current="page"]`).count() === 1, `${u}: ${label} not current`);
    ok(await p.locator('[data-mobile-app]').count() === 1, `${u}: not inside the mobile app`);
    ok(await p.locator('footer:not(.mx footer)').count() === 0, `${u}: website footer rendered`);
  }
  console.log('PASS tabs');

  // 1b. Business and Profile tabs show real data: the outstanding figure matches the website's invoice list,
  // quotations switch without leaving the tab, and document states match the DB.
  await p.goto(`${B}/m/business`);
  const out = (await p.locator('[data-outstanding] dd').first().innerText()).trim();
  await p.goto(`${B}/invoices`);
  const web = (await p.locator('[data-summary="outstanding"] p').nth(1).innerText()).trim();
  ok(out === 'Nothing' ? /^₹0(\.00)?$/.test(web) : out.replace(/\.00$/, '') === web.replace(/\.00$/, ''), `business outstanding ${out} vs website ${web}`);
  await p.goto(`${B}/m`);
  if (await p.locator('[data-unpaid]').count()) {
    const home = (await p.locator('[data-unpaid]').innerText()).replace(/[^0-9]/g, '').replace(/00$/, '');
    ok(home === (out === 'Nothing' ? '0' : out.replace(/[^0-9]/g, '').replace(/00$/, '')) || (home === '' && out === 'Nothing'), `home unpaid ${home} vs business ${out}`);
  }
  await p.goto(`${B}/m/business?tab=quotes`);
  ok(await p.locator('.seg a[aria-current="page"]').innerText() === 'Quotations', 'quotations tab not current');
  ok(await p.locator('[data-business-list="quotes"], [data-business-empty]').count() === 1, 'quotations list missing');
  await p.goto(`${B}/m/profile`);
  ok(await p.locator('[data-profile-card] [role="img"], [data-profile-card] .pass').count() >= 1, 'profile card missing');
  ok(await p.locator('[data-profile-facts] dt').count() >= 1 && await p.locator('[data-profile-pending]').count() === 0, 'profile facts in head');
  console.log('PASS business and profile tabs');

  // 1c. Every link on every tab (and in the card sheet) opens a real page.
  const hrefs = new Set();
  for (const [u] of [...TABS, ['/m/business/invoices'], ['/m/business/quotes'], ['/m/notifications'], ['/m/requirements'], ['/m/profile/edit']]) {
    await p.goto(`${B}${u}`);
    if (u === '/m') { const s = p.locator('[data-pass]'); if (await s.count()) { await s.first().click(); await p.waitForTimeout(400); } }
    for (const h of await p.$$eval('a[href^="/"]', (as) => as.map((a) => a.getAttribute('href')))) hrefs.add(h.split('#')[0]);
  }
  for (const h of hrefs) { const r = await p.request.get(`${B}${h}`, { maxRedirects: 5 }); ok(r.status() < 400, `broken link ${h} -> ${r.status()}`); }
  console.log(`PASS ${hrefs.size} links open`);

  // 2. Pass sheet opens and closes.
  await p.goto(`${B}/m`);
  await p.locator('[data-pass]').click(); await p.getByRole('dialog').waitFor();
  ok(await p.getByRole('dialog').getByText('Membership no.').count() > 0, 'pass sheet content');
  await p.getByRole('button', { name: 'Close' }).click(); await p.waitForTimeout(400);
  ok(!(await p.getByRole('dialog').isVisible().catch(() => false)), 'sheet did not close');
  console.log('PASS pass sheet');

  // 3. Discover: save toggles from the server response and persists in the DB.
  await p.goto(`${B}/m/discover`);
  const save = p.locator('[data-save]').first(); const id = await save.getAttribute('data-save');
  const before = await save.getAttribute('aria-pressed');
  await save.click(); await p.waitForFunction(([i, v]) => document.querySelector(`[data-save="${i}"]`)?.getAttribute('aria-pressed') !== v, [id, before]);
  const me = await db.member.findFirst({ where: { email: 'pm1@quick.local' } });
  const row = await db.engineInteraction.findFirst({ where: { memberId: me.id, recordId: id, saved: true } });
  ok((before === 'true') === !row, 'saved state not persisted');
  await save.click(); await p.waitForTimeout(600);
  console.log('PASS discover save');

  // 4. Invoice flow: needs saved business details; the test sets them for the signed-in member if missing.
  const pm = me;
  ok(pm, 'test member');
  const hadProfile = await db.invoiceProfile.findUnique({ where: { memberId: pm.id } });
  if (!hadProfile) {
    // Without business details the flow is gated up front, before any data entry.
    await p.goto(`${B}/m/business/invoice/new`);
    ok(await p.locator('[data-invoice-gate]').count() === 1, 'gate not shown without business details');
    ok(await p.locator('[data-step-customer]').count() === 0, 'flow shown without business details');
    console.log('PASS business-details gate');
  }
  if (!hadProfile) await db.invoiceProfile.create({ data: { memberId: pm.id, businessName: 'Mobile E2E Traders', address: '1 Test Road', city: 'Hyderabad', stateCode: '36', pincode: '500001' } });
  await p.goto(`${B}/m/business/invoice/new`);
  ok(await p.locator('.dock').count() === 0, 'dock should hide in the invoice flow');
  ok(await p.locator('[data-invoice-gate]').count() === 0, 'gate shown with business details');
  if (await p.getByRole('tab', { name: 'New customer' }).count()) await p.getByRole('tab', { name: 'New customer' }).click();
  await p.getByLabel('Customer or business name').fill('Mobile E2E Customer');
  await p.getByLabel('Address').fill('2 Buyer Street'); await p.getByLabel('City').fill('Hyderabad');
  await p.getByLabel('Pincode').fill('500002'); await p.getByLabel('State').selectOption('36');
  await p.locator('[data-next]').click(); await p.locator('[data-step-items]').waitFor();
  await p.locator('[data-add-item]').click(); await p.locator('[data-item-sheet]').waitFor();
  await p.getByLabel('What are you selling?').fill('Consulting'); await p.getByRole('tab', { name: 'Service' }).click();
  await p.getByLabel('Increase quantity').click();
  await p.getByLabel('Price per unit').fill('1000');
  ok((await p.locator('[data-line-total]').textContent()).includes('2,000.00'), 'line total');
  if (await p.getByLabel('SAC code').count()) await p.getByLabel('SAC code').fill('998311');
  await p.getByRole('button', { name: 'Add to invoice' }).click();
  await p.locator('[data-item-row="0"]').getByText('Consulting').waitFor();
  ok((await p.locator('[data-summary]').getAttribute('aria-label')).includes('2,000.00'), 'summary total');
  await p.locator('[data-item-row="0"]').getByLabel('Increase quantity').click();
  await p.waitForFunction(() => document.querySelector('[data-summary]')?.getAttribute('aria-label')?.includes('3,000.00'));
  await p.locator('[data-item-row="0"]').getByLabel('Decrease quantity').click();
  await p.waitForFunction(() => document.querySelector('[data-summary]')?.getAttribute('aria-label')?.includes('2,000.00'));
  await p.locator('[data-next]').click(); await p.locator('[data-step-dates]').waitFor();
  await p.locator('[data-next]').click(); await p.locator('[data-step-review]').waitFor();
  ok(await p.locator('[data-invoice-done]').count() === 0, 'success shown before issue');
  ok(await p.locator('[data-step-review] [data-paper]').count() === 1, 'full invoice on review');
  await p.locator('[data-issue]').click();
  await p.locator('[data-invoice-done]').waitFor({ timeout: 15000 });
  const number = await p.locator('[data-invoice-done]').getAttribute('data-invoice-done');
  const inv = await db.invoice.findFirst({ where: { memberId: pm.id, number }, include: { items: true } });
  ok(inv && inv.status === 'issued' && inv.total === 200000, `issued invoice in DB (${number}, ${inv?.total})`);
  console.log(`PASS invoice issued ${number}`);

  // 4b. Inner pages: the issued invoice opens in the app, appears in the app list, and "Fully paid" is saved
  // by the server before the page says so. A notification linking to the website invoice opens the app page.
  await p.locator('[data-invoice-done]').getByRole('link', { name: 'Open invoice' }).click();
  await p.waitForURL(new RegExp(`/m/business/invoices/${inv.id}$`));
  ok(await p.locator('[data-invoice-status]').count() === 1 && await p.locator('[data-paper-total]').count() === 1, 'invoice detail');
  ok(await p.locator('.dock').count() === 1, 'dock hidden on invoice detail');
  await p.locator('[data-mark-paid]').click(); await p.locator('[data-confirm-paid]').click();
  await p.locator('[data-toast]').filter({ hasText: 'Marked as paid' }).waitFor({ timeout: 10000 });
  ok((await db.invoice.findUnique({ where: { id: inv.id } })).paidAt, 'paid not saved');
  await p.locator('[data-settled]').waitFor({ timeout: 10000 });
  await p.goto(`${B}/m/business/invoices?status=paid`);
  ok(await p.locator(`[data-doc-list="invoices"] a[href="/m/business/invoices/${inv.id}"]`).count() === 1, 'paid invoice not in app list');
  await p.goto(`${B}/m/business/quotes`);
  ok(await p.locator('[data-doc-list="quotes"], [data-doc-empty]').count() === 1, 'quotes list');
  const note = await db.notification.create({ data: { memberId: pm.id, title: 'E2E invoice notice', link: `/invoices/${inv.id}` } });
  await p.goto(`${B}/m/notifications`);
  ok(await p.locator(`[data-notifications] a[href="/m/business/invoices/${inv.id}"]`).count() === 1, 'notification link not mapped to app');
  ok((await db.notification.findUnique({ where: { id: note.id } })).readAt, 'notification not marked read');
  await db.notification.delete({ where: { id: note.id } });
  await db.invoicePayment.deleteMany({ where: { invoiceId: inv.id } });
  console.log('PASS invoice detail, lists, notifications');

  // 4c. Requirements: post a need in the app (server action, same limits), it opens, and replies box is there.
  await p.goto(`${B}/m/requirements`);
  await p.locator('[data-post-need]').click();
  const t = `E2E need ${Date.now()}`;
  await p.getByLabel('What do you need?').fill(t); await p.getByLabel('Details').fill('Test requirement from the mobile e2e.');
  await p.getByRole('button', { name: 'Post requirement' }).click();
  await p.waitForURL(/\/m\/requirements\/\d+\?posted=1/);
  const lst = await db.listing.findFirst({ where: { memberId: pm.id, title: t } });
  ok(lst, 'requirement not saved');
  ok(await p.locator(`[data-requirement="${lst.id}"]`).count() === 1, 'requirement page');
  await p.goto(`${B}/m/requirements?tab=mine`);
  ok(await p.locator(`[data-req="${lst.id}"]`).count() === 1, 'requirement not in Mine');
  await db.post.deleteMany({ where: { kind: 'REQ_META', link: String(lst.id) } }); await db.listing.delete({ where: { id: lst.id } });
  await p.goto(`${B}/m/profile/edit`);
  ok(await p.locator('[data-edit-photo]').count() === 1 && await p.locator('[data-edit-fields] .row').count() === 4, 'edit profile');
  console.log('PASS requirements and edit profile');
  await db.invoice.delete({ where: { id: inv.id } }).catch(() => {});
  await db.invoiceItem.deleteMany({ where: { invoiceId: inv.id } }).catch(() => {});
  await db.invoiceCustomer.deleteMany({ where: { memberId: pm.id, name: 'Mobile E2E Customer' } }).catch(() => {});
  if (!hadProfile) await db.invoiceProfile.delete({ where: { memberId: pm.id } });

  // 5. Reduced motion: animations are off.
  const rctx = await b.newContext({ ...devices['iPhone 13'], reducedMotion: 'reduce', storageState: await ctx.storageState() });
  const rp = await rctx.newPage(); await rp.goto(`${B}/m`);
  const anim = await rp.locator('[data-pass]').evaluate((e) => getComputedStyle(e).animationName + '|' + getComputedStyle(e, '::after').animationName);
  ok(!/mx-/.test(anim) || /none\|none/.test(anim), `reduced motion still animates: ${anim}`);
  console.log('PASS reduced motion');

  // 6. Overflow at three phone widths.
  for (const w of [360, 390, 430]) {
    const c = await b.newContext({ viewport: { width: w, height: 800 }, isMobile: true, hasTouch: true, storageState: await ctx.storageState() });
    const q = await c.newPage();
    for (const [u] of [...TABS, ['/m/business/invoice/new'], ['/m/business/invoices'], ['/m/business/quotes'], ['/m/notifications'], ['/m/requirements'], ['/m/profile/edit']]) {
      await q.goto(`${B}${u}`); const o = await q.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      ok(o <= 0, `${u} overflows ${o}px at ${w}`);
    }
    await c.close();
  }
  console.log('PASS no overflow 360/390/430');

  // 7. Website untouched: legacy /app and the member dashboard still render their own shells.
  for (const u of ['/dashboard', '/discover', '/app']) { const r = await p.goto(`${B}${u}`); ok(r.status() === 200, `${u} ${r.status()}`); ok(await p.locator('[data-mobile-app]').count() === 0, `${u} wrapped by mobile app`); }
  console.log('PASS website routes unchanged');

  ok(!errs.length, `page errors: ${errs.join(' | ')}`);
  await b.close(); await db.$disconnect(); console.log('ALL PASS');
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
