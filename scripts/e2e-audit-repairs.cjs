// E2E for the engineering-audit repairs: invoice/quotation pages (no 200 cap), enquiry reply limit, referral gate on
// /community, messages polling paused while hidden, the app heartbeat, admin support page check.
// Creates its own test members (mobiles 98765090xx) and removes them at the end. Local / staging databases only.
// Usage: node scripts/e2e-audit-repairs.cjs   (server on http://localhost:3000 with test OTP enabled)
const { chromium, devices } = require('playwright');
const { PrismaClient } = require('@prisma/client');
if (process.env.APP_ENV === 'production') throw new Error('Refusing to run against production data');
const B = process.env.E2E_BASE || 'http://localhost:3000';
const db = new PrismaClient();
const MA = '9876509001', MB = '9876509002', MC = '9876509003'; // MC is not a TEST_MOBILES number: it gets a real code
let fails = 0;
const ok = (c, m) => { if (c) console.log('  ok  ', m); else { fails++; console.log('  FAIL', m); } };

async function cleanup() {
  const ms = await db.member.findMany({ where: { mobile: { in: [MA, MB, MC] } }, select: { id: true } });
  const ids = ms.map((m) => m.id);
  if (!ids.length) return;
  await db.enquiryReply.deleteMany({ where: { enquiry: { toId: { in: ids } } } });
  await db.passportEnquiry.deleteMany({ where: { toId: { in: ids } } });
  await db.invoice.deleteMany({ where: { memberId: { in: ids } } });
  await db.business.deleteMany({ where: { memberId: { in: ids } } });
  await db.referral.deleteMany({ where: { OR: [{ fromId: { in: ids } }, { toId: { in: ids } }] } });
  await db.contactRequest.deleteMany({ where: { OR: [{ fromId: { in: ids } }, { toId: { in: ids } }] } });
  await db.notification.deleteMany({ where: { memberId: { in: ids } } });
  await db.session.deleteMany({ where: { memberId: { in: ids } } });
  await db.otp.deleteMany({ where: { mobile: { in: [MA, MB, MC] } } });
  await db.member.deleteMany({ where: { id: { in: ids } } });
}

async function signIn(p, mobile) {
  await p.goto(`${B}/sign-in`); await p.fill('#mobile', mobile);
  await p.getByRole('button', { name: 'Send code' }).click(); await p.waitForURL('**/verify-otp**');
  await p.getByLabel('Verification code').fill('1234'); await p.getByRole('button', { name: 'Verify and continue' }).click();
  await p.waitForURL((u) => !u.pathname.includes('verify-otp'));
}

(async () => {
  await cleanup();
  const cat = await db.category.findFirst({ where: { NOT: { term: 'lifetime' } } });
  const year = new Date(Date.now() + 300 * 864e5);
  const base = { email: 'audit@example.in', dob: '1990-01-01', type: 'INDIVIDUAL', memberType: 'INDIVIDUAL', status: 'ACTIVE', categoryId: cat?.id ?? null, validUntil: year, data: '{}' };
  const a = await db.member.create({ data: { ...base, mobile: MA, name: 'Audit Tester A' } });
  const b = await db.member.create({ data: { ...base, mobile: MB, name: 'Audit Tester B' } });
  // 120 issued invoices and 60 quotations for A
  const day = (n) => new Date(Date.UTC(2026, 0, 1) + n * 864e5);
  await db.invoice.createMany({ data: Array.from({ length: 120 }, (_, i) => ({ memberId: a.id, kind: 'invoice', status: 'issued', number: `AUD/26-27/${String(i + 1).padStart(4, '0')}`, buyer: JSON.stringify({ name: `Customer ${i + 1}` }), invoiceDate: day(i), dueDate: day(i + 15), total: 10000 + i, issuedAt: day(i) })) });
  await db.invoice.createMany({ data: Array.from({ length: 60 }, (_, i) => ({ memberId: a.id, kind: 'quote', status: 'issued', number: `QAUD/26-27/${String(i + 1).padStart(4, '0')}`, buyer: JSON.stringify({ name: `Prospect ${i + 1}` }), invoiceDate: day(i), dueDate: day(400 + i), total: 5000 + i })) });
  const enq = await db.passportEnquiry.create({ data: { ref: `ENQ-AUDIT-${Date.now()}`, toId: a.id, name: 'Visitor', email: 'visitor@example.in', type: 'general', subject: 'Price list', message: 'Please share your price list.', sourceHash: 'audit' } });

  const br = await chromium.launch();
  try {
    console.log('Stage 7: invoice and quotation pages');
    const ctx = await br.newContext({ viewport: { width: 1280, height: 900 } }); const p = await ctx.newPage();
    await signIn(p, MA);
    await p.goto(`${B}/invoices`);
    ok((await p.locator('a[href^="/invoices/"]').filter({ hasText: 'AUD/26-27/' }).count()) === 50, 'website invoices: page 1 shows 50');
    ok(await p.getByText('Page 1 of 3 · 120 invoices').isVisible(), 'website invoices: "Page 1 of 3 · 120 invoices"');
    ok(await p.getByText('AUD/26-27/0120').first().isVisible(), 'website invoices: newest first');
    await p.getByRole('link', { name: 'Older' }).click(); await p.waitForURL('**page=2**');
    await p.goto(`${B}/invoices?page=3`);
    ok((await p.locator('a[href^="/invoices/"]').filter({ hasText: 'AUD/26-27/' }).count()) === 20, 'website invoices: page 3 shows the last 20');
    ok(await p.getByText('AUD/26-27/0001').first().isVisible(), 'website invoices: the oldest invoice is reachable (was cut off by the 200 cap design)');
    await p.goto(`${B}/invoices?page=99`);
    ok(await p.getByText('Page 3 of 3').isVisible(), 'website invoices: page past the end shows the last page');
    await p.goto(`${B}/quotes`);
    ok(await p.getByText('Page 1 of 2 · 60 quotations').isVisible(), 'website quotations: 2 pages');
    const m = await (await br.newContext({ ...devices['Pixel 5'], storageState: await ctx.storageState() })).newPage();
    await m.goto(`${B}/m/business/invoices`);
    ok((await m.locator('[data-doc-list] li').count()) === 50, 'app invoices: page 1 shows 50');
    ok(await m.getByText('Page 1 of 3').isVisible(), 'app invoices: page indicator');
    await m.goto(`${B}/m/business/invoices?page=3`);
    ok((await m.locator('[data-doc-list] li').count()) === 20, 'app invoices: page 3 shows 20');
    await m.goto(`${B}/m/business/quotes?page=2`);
    ok((await m.locator('[data-doc-list] li').count()) === 10, 'app quotations: page 2 shows 10');

    console.log('Stage 6: app heartbeat and hidden-tab polling');
    let beats = 0; m.on('request', (r) => { if (r.url().endsWith('/api/presence') && r.method() === 'POST') beats++; });
    await m.goto(`${B}/m`); await m.waitForTimeout(32_000);
    ok(beats >= 1, `app sends the presence heartbeat (${beats} in 32 s)`);
    const msg = await ctx.newPage();
    let inbox = 0; msg.on('request', (r) => { if (r.url().includes('/api/dm/inbox')) inbox++; });
    await msg.goto(`${B}/messages`);
    await msg.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
    await msg.waitForTimeout(7_000); const afterFirst = inbox; await msg.waitForTimeout(25_000);
    ok(inbox === afterFirst, `messages: no inbox polling while hidden (${inbox - afterFirst} calls in 25 s)`);
    await msg.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });
    await msg.waitForTimeout(1_500);
    ok(inbox > afterFirst, 'messages: refreshes as soon as the tab is visible again');

    console.log('Security: enquiry replies are capped');
    for (let i = 1; i <= 6; i++) {
      await p.goto(`${B}/enquiries?id=${enq.id}`);
      await p.fill('#reply', `Reply number ${i}: our price list is attached on the Passport.`);
      await p.getByRole('button', { name: 'Send reply' }).click();
      await p.waitForTimeout(1200);
    }
    const replies = await db.enquiryReply.count({ where: { enquiryId: enq.id } });
    ok(replies === 5, `enquiry: 5 replies stored, the 6th refused (${replies})`);
    ok(await p.getByText('You can send up to 5 replies to one enquiry a day').isVisible(), 'enquiry: limit message shown');

    console.log('Security: referrals need Biz Connect on the server too');
    const before = await db.referral.count({ where: { fromId: a.id } });
    await p.goto(`${B}/community?tab=collaborate`);
    const refBtn = p.getByRole('button', { name: /referral/i }).first();
    if (await refBtn.isVisible().catch(() => false) && await refBtn.isEnabled()) {
      await refBtn.click();
      const dlg = p.getByRole('dialog', { name: 'Send a business referral' });
      await dlg.locator('#ref-to').selectOption(b.id);
      for (const f of await dlg.locator('input[type="text"], input:not([type]), textarea').all()) await f.fill('Audit Prospect Pvt Ltd needs 500 cartons a month');
      await dlg.getByRole('button', { name: 'Send referral' }).click(); await p.waitForTimeout(1500);
      ok((await db.referral.count({ where: { fromId: a.id } })) === before, 'community: an Affiliate member cannot create a referral');
      ok(await p.getByText('Referrals are part of Biz Connect membership.').isVisible(), 'community: the reason is shown');
    } else {
      ok((await db.referral.count({ where: { fromId: a.id } })) === before, 'community: referral form not offered; no referral created');
    }
    await p.goto(`${B}/referrals`);
    ok((await p.locator('[data-level-locked="/referrals"]').count()) === 1, 'referrals page stays locked for Affiliate');

    console.log('Sign-in code goes by SMS and email');
    const dir = process.env.EMAIL_CAPTURE_DIR;
    if (!dir || process.env.EMAIL_TRANSPORT !== 'capture') ok(false, 'set EMAIL_TRANSPORT=capture and EMAIL_CAPTURE_DIR to match the server');
    else {
      const { readdirSync, readFileSync } = require('node:fs');
      const c = await db.member.create({ data: { ...base, mobile: MC, name: 'Audit Tester C', email: 'audit.c@example.in', data: JSON.stringify({ emailConfirmed: { email: 'audit.c@example.in' } }) } });
      const seen = new Set(readdirSync(dir));
      const q = await (await br.newContext()).newPage();
      await q.goto(`${B}/sign-in`); await q.fill('#mobile', MC); await q.getByRole('button', { name: 'Send code' }).click();
      await q.waitForURL('**/verify-otp**');
      ok(await q.getByText('and to your email if you have confirmed it in Settings').isVisible(), 'code page says SMS and email');
      let mail = null;
      for (let i = 0; i < 40 && !mail; i++) { mail = readdirSync(dir).find((f) => !seen.has(f) && f.endsWith('-otp.json')) || null; if (!mail) await q.waitForTimeout(250); }
      ok(!!mail, 'sign-in code emailed as well as sent by SMS');
      const sent = mail ? JSON.parse(readFileSync(`${dir}/${mail}`, 'utf8')) : {};
      ok(sent.to === 'audit.c@example.in', 'email copy goes to the confirmed address');
      const code = (String(sent.text || '').match(/\b\d{6}\b/) || [])[0];
      ok(!!code, 'email carries a 6-digit code');
      ok((await db.otp.count({ where: { mobile: MC } })) === 1, 'one code for both channels');
      if (code) {
        await q.getByLabel('Verification code').fill(code); await q.getByRole('button', { name: 'Verify and continue' }).click();
        await q.waitForURL((u) => !u.pathname.includes('verify-otp'));
        ok((await db.session.count({ where: { memberId: c.id } })) === 1, 'the emailed code signs the member in');
      }
    }

    console.log('Security (IDOR): Innovation Hub shows only listed members\' businesses');
    const bizB = await db.business.create({ data: { memberId: b.id, name: 'Audit Hub Biz B', primary: true, data: JSON.stringify({ shortDesc: 'Hub check' }) } });
    await p.goto(`${B}/innovation-hub/startups/${bizB.id}`);
    ok(await p.getByRole('heading', { name: 'Audit Hub Biz B' }).isVisible(), 'a listed member\'s business opens');
    await db.member.update({ where: { id: b.id }, data: { status: 'CANCELLED' } });
    const r404 = await p.goto(`${B}/innovation-hub/startups/${bizB.id}`);
    ok(r404.status() === 404 && (await p.getByRole('heading', { name: 'Audit Hub Biz B' }).count()) === 0, 'a cancelled member\'s business opened by its ID is not found');
    await p.goto(`${B}/innovation-hub`);
    ok((await p.getByText('Audit Hub Biz B').count()) === 0, 'a cancelled member\'s business is not listed in the Hub');
    await db.member.update({ where: { id: b.id }, data: { status: 'ACTIVE' } });

    console.log('Security: admin support ticket page needs an admin');
    const anon = await (await br.newContext()).newPage();
    await anon.goto(`${B}/admin/support/1`);
    ok(anon.url().includes('/admin/sign-in'), 'admin ticket page sends a visitor to admin sign-in');
    await p.goto(`${B}/admin/support/1`);
    ok(!p.url().includes('/admin/support/1') || (await p.getByRole('heading', { name: /^#1/ }).count()) === 0, 'admin ticket page is not shown to a member');
  } finally {
    await br.close(); await cleanup(); await db.$disconnect();
  }
  console.log(fails ? `AUDIT REPAIRS: ${fails} FAILED` : 'AUDIT REPAIRS PASS');
  process.exit(fails ? 1 : 0);
})().catch(async (e) => { console.error('FAIL', e.message); await cleanup().catch(() => {}); process.exit(1); });
