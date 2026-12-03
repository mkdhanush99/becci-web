// Enquiries (Figma Q1–Q3) end to end, local test data only (cleaned before and after):
// visitor form with validation, honeypot and rate limit; product "Enquire" link; sent page; member inbox with
// filters, detail, reply (email to the sender), close, spam and restore; isolation between members; admin
// oversight shows metadata only; 390 px layouts.
// Server: ALLOW_TEST_OTP=true EMAIL_TRANSPORT=capture. Usage: node scripts/e2e-enquiries.cjs <outdir>
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const fs = require('node:fs');
const B = 'http://localhost:3000';
const ok = (c, m) => { if (!c) throw new Error(m); };
(async () => {
  if (process.env.APP_ENV === 'production') throw new Error('refusing to run against production');
  const out = process.argv[2] || '.'; fs.mkdirSync(out, { recursive: true });
  const db = new PrismaClient();
  const OWNER = '9876500011', OTHER = '9876500013', ADMIN = '9999999999';
  const owner = await db.member.findUnique({ where: { mobile: OWNER } });
  const p0 = await db.passport.findUnique({ where: { memberId: owner.id } });
  ok(p0, 'owner has no Passport (run e2e-passport first)');
  await db.passport.update({ where: { id: p0.id }, data: { status: 'live', audience: 'public' } });
  const slug = p0.slug;
  const clean = () => db.passportEnquiry.deleteMany({ where: { toId: owner.id } });
  await clean();
  await db.otp.deleteMany({ where: { mobile: { in: [OWNER, OTHER, ADMIN] } } });
  await db.member.updateMany({ where: { mobile: ADMIN }, data: { mfaSecret: '', mfaAt: null, mfaLastStep: 0, mfaFails: 0, mfaLockedUntil: null } });
  const b = await chromium.launch();
  const errs = [];
  const watch = (p) => p.on('pageerror', (e) => errs.push(e.message));
  const noH = async (p, l) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'horizontal scroll ' + l);
  try {
    // Q1: visitor finds the form from the Passport
    const vctx = await b.newContext({ viewport: { width: 1440, height: 1000 } }); const v = await vctx.newPage(); watch(v);
    await v.goto(`${B}/p/${slug}`);
    await v.getByRole('link', { name: 'Send an enquiry' }).click(); await v.waitForURL(`**/p/${slug}/enquire`);
    await v.getByRole('heading', { name: 'Send an enquiry' }).waitFor();
    // Validation: summary plus field errors; typed values survive
    await v.fill('#business', 'Sample Traders');
    await v.getByRole('button', { name: 'Send enquiry' }).click();
    await v.getByText(/things need your attention/).waitFor();
    await v.getByText('Enter your name.').first().waitFor();
    ok((await v.inputValue('#business')) === 'Sample Traders', 'typed value lost');
    await v.screenshot({ path: `${out}/q1-errors.png`, fullPage: true });
    // Honeypot: filled by a bot → "sent" page, nothing stored
    await v.fill('#name', 'Bot'); await v.fill('#email', 'bot@example.in'); await v.selectOption('#type', 'general');
    await v.fill('#subject', 'Buy now'); await v.fill('#message', 'Spam spam spam spam');
    await v.check('input[name=consent]');
    await v.evaluate(() => { document.querySelector('input[name=website]').value = 'http://spam.example'; });
    await v.getByRole('button', { name: 'Send enquiry' }).click(); await v.waitForURL(`**/enquire/sent**`);
    ok((await db.passportEnquiry.count({ where: { toId: owner.id } })) === 0, 'honeypot enquiry stored');
    // Real send
    const send = async (i) => {
      await v.goto(`${B}/p/${slug}/enquire`);
      await v.fill('#name', 'Ravi Kumar'); await v.fill('#business', 'Sample Traders'); await v.fill('#email', `ravi.k${i}@example.in`);
      await v.selectOption('#type', 'product'); await v.fill('#subject', `Bulk order ${i} — 40 kg`);
      await v.fill('#message', 'Namaste. We would like 40 kg every month in 1 kg packs. Please share your bulk price.');
      await v.check('input[name=consent]'); await v.getByRole('button', { name: 'Send enquiry' }).click();
    };
    await send(1); await v.waitForURL(/enquire\/sent\?ref=ENQ-\d{4}-\d{6}/);
    await v.getByRole('heading', { name: 'Enquiry sent' }).waitFor();
    await v.screenshot({ path: `${out}/q1-sent.png` });
    const e1 = await db.passportEnquiry.findFirst({ where: { toId: owner.id }, orderBy: { createdAt: 'desc' } });
    ok(e1 && e1.status === 'new' && e1.sourceHash.length === 32 && !/\d+\.\d+\.\d+/.test(e1.sourceHash), 'enquiry not stored as expected');
    await new Promise((r) => setTimeout(r, 1500));
    ok(await db.emailLog.findFirst({ where: { memberId: owner.id, template: 'passportEnquiry' } }), 'member not emailed');
    // Product link pre-selects the item
    await v.goto(`${B}/p/${slug}`);
    const enquireLink = v.getByRole('link', { name: 'Enquire' }).first();
    if (await enquireLink.count()) {
      await enquireLink.click(); await v.waitForURL(/enquire\?about=/);
      ok((await v.inputValue('#about')) !== '', 'product not pre-selected');
    }
    // Rate limit: 5 an hour from one network address
    for (let i = 2; i <= 5; i++) { await send(i); await v.waitForURL(/enquire\/sent/); }
    await send(6); await v.getByText(/You can send more in \d+ minutes?/).waitFor();
    await v.screenshot({ path: `${out}/q1-limit.png` });
    ok((await db.passportEnquiry.count({ where: { toId: owner.id } })) === 5, 'rate limit not enforced');
    // 390: form fits
    await v.setViewportSize({ width: 390, height: 844 }); await v.goto(`${B}/p/${slug}/enquire`); await noH(v, 'form 390');
    await v.screenshot({ path: `${out}/q1-390.png`, fullPage: true });
    console.log('Q1 OK');

    // Q2/Q3: member inbox
    const sign = async (mobile, vp) => {
      const ctx = await b.newContext({ viewport: vp }); const p = await ctx.newPage(); watch(p);
      await p.goto(`${B}/sign-in`); await p.fill('#mobile', mobile); await p.getByRole('button', { name: 'Send code' }).click(); await p.waitForURL('**/verify-otp**');
      await p.getByLabel('Verification code').fill('1234'); await p.getByRole('button', { name: 'Verify and continue' }).click(); await p.waitForURL('**/dashboard');
      return { ctx, p };
    };
    const m = await sign(OWNER, { width: 1440, height: 1000 });
    await m.p.getByRole('link', { name: 'Enquiries' }).first().click(); await m.p.waitForURL('**/enquiries');
    await m.p.getByRole('link', { name: 'New (5)' }).waitFor();
    await m.p.screenshot({ path: `${out}/q2-list.png`, fullPage: true });
    await m.p.getByRole('link', { name: /Bulk order 5/ }).click(); await m.p.waitForURL(/enquiries\?id=/);
    await m.p.getByRole('heading', { name: 'Bulk order 5 — 40 kg' }).waitFor();
    await m.p.getByText('ravi.k5@example.in').waitFor();
    // Reply: empty is refused; then sent through BECCI
    await m.p.getByRole('button', { name: 'Send reply' }).click(); await m.p.getByText('Write your reply.').waitFor();
    await m.p.fill('#reply', 'Thank you, Ravi. Our bulk price is ₹420 per kg for 1 kg packs.');
    await m.p.getByRole('button', { name: 'Send reply' }).click(); await m.p.getByText('Reply sent.').waitFor();
    const r5 = await db.passportEnquiry.findFirst({ where: { toId: owner.id, subject: 'Bulk order 5 — 40 kg' } });
    ok(r5.status === 'responded', 'not responded');
    await new Promise((r) => setTimeout(r, 1500));
    const mail = await db.emailLog.findFirst({ where: { template: 'enquiryReply' }, orderBy: { createdAt: 'desc' } });
    ok(mail && !mail.memberId, 'reply email to the sender not queued');
    await m.p.screenshot({ path: `${out}/q3-detail.png`, fullPage: true });
    // Close, spam, restore
    await m.p.getByRole('button', { name: 'Mark closed' }).click(); await m.p.getByText('Reopen').waitFor();
    await m.p.goto(`${B}/enquiries?status=new`); await m.p.getByRole('link', { name: /Bulk order 4/ }).click();
    await m.p.getByRole('button', { name: 'Report as spam' }).click(); await m.p.getByText('Marked as spam.').waitFor();
    await m.p.goto(`${B}/enquiries`); ok(!(await m.p.getByRole('link', { name: /Bulk order 4/ }).count()), 'spam shown in All');
    await m.p.goto(`${B}/enquiries?status=spam`); await m.p.getByRole('link', { name: /Bulk order 4/ }).click();
    await m.p.getByRole('button', { name: 'Not spam' }).click(); await m.p.getByRole('button', { name: 'Mark closed' }).waitFor();
    ok(await db.auditLog.findFirst({ where: { actorId: owner.id, action: 'enquiry:spam' } }), 'spam not audited');
    // Owner's own Passport form explains instead of sending
    await m.p.goto(`${B}/p/${slug}/enquire`); await m.p.getByText('This is your own Passport.').waitFor();
    // 390: list, then detail with back link
    await m.p.setViewportSize({ width: 390, height: 844 }); await m.p.goto(`${B}/enquiries`); await noH(m.p, 'inbox 390');
    await m.p.screenshot({ path: `${out}/q2-390.png`, fullPage: true });
    await m.p.getByRole('link', { name: /Bulk order 3/ }).click(); await m.p.waitForURL(/enquiries\?id=/);
    await m.p.getByRole('heading', { name: 'Bulk order 3 — 40 kg' }).waitFor();
    ok(!(await m.p.getByRole('heading', { name: 'Enquiries', level: 1 }).isVisible()), 'list shown with detail on phone');
    await noH(m.p, 'detail 390'); await m.p.screenshot({ path: `${out}/q3-390.png`, fullPage: true });
    console.log('Q2/Q3 OK');

    // Isolation: another member cannot open it
    const o = await sign(OTHER, { width: 1280, height: 900 });
    await o.p.goto(`${B}/enquiries?id=${r5.id}`); await o.p.getByText('This enquiry is not in your inbox.').waitFor();
    ok(!(await o.p.content()).includes('ravi.k5@example.in'), 'other member saw the enquiry');
    // Admin oversight: metadata, no message or sender email
    const actx = await b.newContext({ viewport: { width: 1440, height: 1000 } }); const ap = await actx.newPage(); watch(ap);
    await ap.goto(`${B}/admin`); await ap.waitForURL('**/admin/sign-in');
    await ap.fill('#mobile', ADMIN); await ap.getByRole('button', { name: 'Send code' }).click();
    await ap.waitForURL('**/admin/sign-in?step=otp'); await ap.fill('#code', '1234'); await ap.getByRole('button', { name: 'Continue' }).click();
    await ap.getByRole('heading', { name: /authenticator/ }).waitFor(); await ap.fill('#totp', '000000'); await ap.getByRole('button', { name: 'Verify and sign in' }).click(); await ap.waitForURL(`${B}/admin`);
    await ap.goto(`${B}/admin/enquiries`); await ap.getByText(r5.ref).waitFor();
    const html = await ap.content();
    ok(!html.includes('ravi.k5@example.in') && !html.includes('40 kg every month'), 'admin saw enquiry content');
    ok(!errs.length, 'page errors: ' + errs.join(' | '));
    console.log('ENQUIRIES PASS');
  } finally {
    await clean();
    await b.close(); await db.$disconnect();
  }
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
