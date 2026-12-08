// KYB autofill: "Add your business" looks up Udyam / GSTIN / CIN through IDSPay (mock on 4599) and fills the business.
// A found record fills the name; on save the number (encrypted, private), constitution and year are stored.
// Not-found and errors are shown as "not a verification result". Usage: node scripts/e2e-kyb.cjs <outdir>
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient();
const ok = (c, m) => { if (!c) throw new Error(m); };
(async () => {
  const out = process.argv[2] || '.';
  const mobile = process.env.KYB_MOBILE || '9876500012';
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 1440, height: 960 } })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:3000/sign-in'); await p.fill('#mobile', mobile);
  await p.getByRole('button', { name: 'Send code' }).click(); await p.waitForURL('**/verify-otp**');
  await p.getByLabel('Verification code').fill('1234'); await p.getByRole('button', { name: 'Verify and continue' }).click();
  await p.waitForURL(u => !u.pathname.includes('verify-otp'));

  await p.goto('http://localhost:3000/businesses/new');
  await p.locator('[data-kyb-lookup]').waitFor();
  // Not found (Udyam)
  await p.fill('#lookupNumber', 'UDYAM-TS-02-0099999'); await p.getByRole('button', { name: 'Fetch details' }).click();
  await p.locator('[data-lookup-result="not_verified"]').waitFor();
  // GSTIN found → name filled
  await p.getByRole('tab', { name: 'GSTIN' }).click();
  await p.fill('#lookupNumber', '36abcde1234f1z5'); await p.getByRole('button', { name: 'Fetch details' }).click();
  await p.locator('[data-lookup-result="verified"]').waitFor();
  ok(await p.inputValue('#name') === 'LAKSHMI HANDLOOMS', 'name filled from GST trade name');
  await p.screenshot({ path: `${out}/kyb-found.png`, fullPage: true });
  await p.getByRole('button', { name: /Create and continue|Save/ }).first().click();
  await p.waitForURL('**/identity?setup=1');
  const m = await db.member.findFirst({ where: { mobile }, select: { id: true } });
  const biz = await db.business.findFirst({ where: { memberId: m.id, name: 'LAKSHMI HANDLOOMS' }, orderBy: { createdAt: 'desc' } });
  ok(biz, 'business created');
  const d = JSON.parse(biz.data);
  ok(d.regs?.gstin?.masked && !JSON.stringify(d).includes('36ABCDE1234F1Z5'), 'GSTIN stored encrypted + masked');
  ok(d.regs.gstin.fetched?.source === 'gst' && !d.regs.gstin.verified, 'marked as fetched, not BECCI-verified');
  ok(d.constitution === 'Proprietorship', `constitution from register, got ${d.constitution}`);
  ok(d.established === '2019', `year from register, got ${d.established}`);
  // A forged lookup id is ignored.
  await p.goto('http://localhost:3000/businesses/new');
  await p.fill('#name', 'Forged Lookup Co');
  await p.evaluate(() => { const f = document.getElementById('biz-new'); const i = document.createElement('input'); i.type = 'hidden'; i.name = 'lookupId'; i.value = 'not-a-real-id'; f.appendChild(i); });
  await p.getByRole('button', { name: /Create and continue|Save/ }).first().click();
  await p.waitForURL('**/identity?setup=1');
  const f = await db.business.findFirst({ where: { memberId: m.id, name: 'Forged Lookup Co' } });
  ok(!JSON.parse(f.data).regs, 'forged lookup id adds nothing');
  await b.close(); await db.$disconnect();
  if (errs.length) throw new Error(errs.join('\n'));
  console.log('kyb OK no page errors');
})().catch(async (e) => { console.error(e); process.exit(1); });
