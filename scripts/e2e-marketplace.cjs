// BECCI Marketplace & B2B Commerce — Phase 2 end-to-end test at 1440px and 390px.
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const B = 'http://localhost:3000';
const ok = (c, m) => { if (!c) throw new Error(m); };

(async () => {
  if (process.env.APP_ENV === 'production') throw new Error('refusing to run against production');
  const out = process.argv[2] || '.';
  const db = new PrismaClient();
  const seller = await db.member.findUnique({ where: { mobile: '9876500011' } });
  const buyer = await db.member.findUnique({ where: { mobile: '9876500013' } });
  ok(seller && buyer, 'missing test members 9876500011/13');
  const biz = await db.business.findFirst({ where: { memberId: seller.id, archivedAt: null } });
  ok(biz, 'missing business for 9876500011');

  // Ensure at least 2 public catalogue items exist for discovery
  const existingCount = await db.catalogueItem.count({ where: { businessId: biz.id, visibility: 'public' } });
  if (existingCount === 0) {
    await db.catalogueItem.create({
      data: {
        businessId: biz.id, kind: 'product', name: 'Gongura Pickle (Bulk Jar)', groupName: 'Pickles',
        visibility: 'public', featured: true,
        data: JSON.stringify({ unit: 'Jar', minOrder: '50 jars', availability: 'in_stock', shortDesc: 'Authentic Andhra gongura pickle in bulk retail packs.', price: { mode: 'fixed', amount: 220 }, priceVis: 'public' }),
      },
    });
    await db.catalogueItem.create({
      data: {
        businessId: biz.id, kind: 'service', name: 'Private-label Spice Packing', groupName: '',
        visibility: 'public', featured: false,
        data: JSON.stringify({ shortDesc: 'Custom FSSAI-compliant spice packing.', duration: '1 week', serviceArea: 'Telangana', price: { mode: 'request' }, priceVis: 'public' }),
      },
    });
  }

  await db.listing.deleteMany({ where: { memberId: buyer.id, kind: { in: ['ENQUIRY', 'RFQ'] } } });
  await db.post.deleteMany({ where: { kind: 'MARKET_MOD' } });
  await db.otp.deleteMany({ where: { mobile: { in: ['9876500011', '9876500013', '9999999999'] } } });

  const b = await chromium.launch();
  const signIn = async (mobile, vp, expectUrl = '**/dashboard') => {
    const ctx = await b.newContext({ viewport: vp }); const p = await ctx.newPage();
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(`${B}/sign-in`); await p.fill('#mobile', mobile);
    await p.getByRole('button', { name: 'Send code' }).click(); await p.waitForURL('**/verify-otp**');
    await p.getByLabel('Verification code').fill('1234'); await p.getByRole('button', { name: 'Verify and continue' }).click();
    await p.waitForURL(/admin$/.test(expectUrl) ? '**/admin/sign-in' : expectUrl); if (/admin$/.test(expectUrl)) { await p.fill('#totp', '000000'); await p.getByRole('button', { name: 'Verify and sign in' }).click(); await p.waitForURL(expectUrl); }; return { ctx, p, errs };
  };

  // 1. Buyer: discover, save, detail enquiry, RFQ, report
  const uBuyer = await signIn('9876500013', { width: 1440, height: 1024 });
  global.__p = uBuyer.p;
  await uBuyer.p.getByRole('navigation', { name: 'Member' }).first().getByRole('button', { name: 'Explore' }).click(); // Explore starts collapsed
  await uBuyer.p.getByRole('link', { name: 'Marketplace', exact: true }).first().click();
  await uBuyer.p.waitForURL('**/marketplace');
  await uBuyer.p.getByText(/listings?, featured first/).waitFor();
  await uBuyer.p.screenshot({ path: `${out}/marketplace-desktop.png`, fullPage: true });

  await uBuyer.p.getByRole('link', { name: 'View & enquire' }).first().click();
  await uBuyer.p.waitForURL('**/marketplace/item/**');
  await uBuyer.p.getByRole('button', { name: 'Send enquiry / request quote' }).click();
  await uBuyer.p.fill('#enq-qty', '100 jars');
  await uBuyer.p.fill('#enq-loc', 'Hyderabad');
  await uBuyer.p.fill('#enq-msg', 'Need wholesale quote for 100 jars delivered to Begumpet.');
  await uBuyer.p.getByRole('button', { name: 'Send enquiry', exact: true }).click();
  await uBuyer.p.getByText('Enquiry sent to supplier').waitFor();

  // Report listing
  await uBuyer.p.getByRole('button', { name: 'Report listing' }).click();
  await uBuyer.p.getByRole('alertdialog').locator('textarea').fill('Test moderation report check');
  await uBuyer.p.getByRole('button', { name: 'Submit report' }).click();
  await uBuyer.p.getByText('Listing reported for BECCI review').waitFor();

  // Submit B2B RFQ
  await uBuyer.p.goto(`${B}/marketplace`);
  await uBuyer.p.getByRole('button', { name: 'Submit B2B RFQ' }).click();
  await uBuyer.p.fill('#rfq-title', '5000 food-grade glass jars');
  await uBuyer.p.fill('#rfq-qty', '5,000 units');
  await uBuyer.p.fill('#rfq-loc', 'Hyderabad, Telangana');
  await uBuyer.p.fill('#rfq-specs', '500ml amber glass jars with lug caps.');
  await uBuyer.p.getByRole('button', { name: 'Submit RFQ' }).click();
  await uBuyer.p.getByText('5000 food-grade glass jars').waitFor();
  await uBuyer.p.screenshot({ path: `${out}/marketplace-rfq-desktop.png`, fullPage: true });
  console.log('buyer discovery, enquiry, report & RFQ OK');

  // 2. Seller: respond with quotation
  const uSeller = await signIn('9876500011', { width: 1440, height: 1024 });
  await uSeller.p.goto(`${B}/marketplace?tab=enquiries`);
  await uSeller.p.getByText('5000 food-grade glass jars').waitFor();
  await uSeller.p.getByRole('button', { name: 'Submit quote / reply' }).first().click();
  await uSeller.p.fill('#q-price', '₹48,000 + GST');
  await uSeller.p.fill('#q-lead', '7 working days');
  await uSeller.p.fill('#q-notes', 'Ex-works Hyderabad, 50% advance.');
  await uSeller.p.getByRole('button', { name: 'Send quotation' }).click();
  await uSeller.p.getByText('₹48,000 + GST').waitFor();
  console.log('seller quotation OK');

  // 3. Buyer: quotation comparison & accept
  await uBuyer.p.goto(`${B}/marketplace?tab=enquiries`);
  await uBuyer.p.getByText('₹48,000 + GST').waitFor();
  await uBuyer.p.getByRole('button', { name: 'Accept quote' }).first().click();
  await uBuyer.p.getByText('ACCEPTED').first().waitFor();
  console.log('buyer accept quote OK');

  // 4. Admin moderation
  const adm = await signIn('9999999999', { width: 1440, height: 1024 }, '**/admin');
  await adm.p.goto(`${B}/admin/marketplace`);
  await adm.p.getByText('Test moderation report check').waitFor();
  await adm.p.getByRole('button', { name: 'Dismiss report' }).first().click();
  await adm.p.getByText('No open reports.').waitFor();
  await adm.p.screenshot({ path: `${out}/admin-marketplace-desktop.png`, fullPage: true });
  console.log('admin moderation OK');

  // 5. Mobile 390px check
  const mob = await signIn('9876500013', { width: 390, height: 844 });
  await mob.p.goto(`${B}/marketplace`); await mob.p.waitForLoadState('networkidle');
  const sw = await mob.p.evaluate(() => document.documentElement.scrollWidth);
  ok(sw <= 390, `marketplace mobile horizontal scroll ${sw}`);
  await mob.p.screenshot({ path: `${out}/marketplace-mobile.png`, fullPage: true });

  console.log('mobile OK', [...uBuyer.errs, ...uSeller.errs, ...adm.errs, ...mob.errs].length ? 'ERRORS: ' + [...uBuyer.errs, ...uSeller.errs, ...adm.errs, ...mob.errs].join(' | ') : 'no page errors');
  await b.close(); await db.$disconnect();
})().catch(async e => {
  console.error('FAIL', e.message.split('\n')[0]);
  try { await global.__p?.screenshot({ path: (process.argv[2] || '.') + '/FAIL-mkt.png', fullPage: true }); } catch {}
  process.exit(1);
});
