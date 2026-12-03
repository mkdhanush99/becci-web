// Verification centre end to end, local test data only (business data restored, requests removed afterwards):
// member requests Udyam verification with a document (consent and file checks), officer opens the document (audited,
// members refused), asks for a new document, member re-uploads, officer approves (confirmation required), badge on
// the Passport and business page, same number keeps it, officer withdraws it, a changed number blocks approval, 390 px.
// Server: ALLOW_TEST_OTP=true EMAIL_TRANSPORT=capture. Usage: node scripts/e2e-verification.cjs <outdir>
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const fs = require('node:fs');
const B = 'http://localhost:3000';
const ok = (c, m) => { if (!c) throw new Error(m); };
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n');
const NUM = 'UDYAM-TS-02-0012345', NUM2 = 'UDYAM-TS-02-0099999';
(async () => {
  if (process.env.APP_ENV === 'production') throw new Error('refusing to run against production');
  const out = process.argv[2] || '.'; fs.mkdirSync(out, { recursive: true });
  const db = new PrismaClient();
  const L = '9876500011', P = '9876500013', ADMIN = '9999999999';
  const lak = await db.member.findUnique({ where: { mobile: L } });
  const biz = await db.business.findFirst({ where: { memberId: lak.id, archivedAt: null }, orderBy: [{ primary: 'desc' }, { createdAt: 'asc' }] });
  ok(biz, 'Lakshmi has no business (run e2e-business first)');
  const original = biz.data, originalVis = biz.visibility;
  const pp = await db.passport.findUnique({ where: { memberId: lak.id } });
  const pp0 = pp && { status: pp.status, audience: pp.audience };
  const clean = async () => {
    const rs = await db.verificationRequest.findMany({ where: { businessId: biz.id } });
    await db.verificationRequest.deleteMany({ where: { businessId: biz.id } });
    await db.document.deleteMany({ where: { id: { in: rs.map((r) => r.docId) } } });
    await db.notification.deleteMany({ where: { memberId: lak.id, link: '/verification' } });
  };
  await clean();
  const d0 = JSON.parse(original || '{}'); if (d0.regs) { delete d0.regs.udyam; }
  await db.business.update({ where: { id: biz.id }, data: { data: JSON.stringify({ ...d0, regs: d0.regs ?? {} }), visibility: 'public' } });
  if (pp) await db.passport.update({ where: { id: pp.id }, data: { status: 'live', audience: 'public' } });
  await db.otp.deleteMany({ where: { mobile: { in: [L, P, ADMIN] } } });
  await db.member.updateMany({ where: { mobile: ADMIN }, data: { mfaSecret: '', mfaAt: null, mfaLastStep: 0, mfaFails: 0, mfaLockedUntil: null } });
  const b = await chromium.launch();
  const errs = [];
  const watch = (p) => p.on('pageerror', (e) => errs.push(e.message));
  const noH = async (p, l) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'horizontal scroll ' + l);
  const sign = async (mobile, vp) => {
    const ctx = await b.newContext({ viewport: vp }); const p = await ctx.newPage(); watch(p);
    await p.goto(`${B}/sign-in`); await p.fill('#mobile', mobile); await p.getByRole('button', { name: 'Send code' }).click(); await p.waitForURL('**/verify-otp**');
    await p.getByLabel('Verification code').fill('1234'); await p.getByRole('button', { name: 'Verify and continue' }).click(); await p.waitForURL('**/dashboard');
    return p;
  };
  const setNumber = async (p, n) => {
    await p.goto(`${B}/businesses/${biz.id}/registrations`);
    const other = p.getByRole('button', { name: /Show other registrations/ }); if (await other.count()) await other.click();
    await p.getByRole('button', { name: /^(Add|Edit) Udyam$/ }).first().click();
    await p.fill('#reg-number', n); await p.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();
    await p.getByRole('dialog').waitFor({ state: 'detached' });
    const row = await db.business.findUnique({ where: { id: biz.id } }); const d = JSON.parse(row.data);
    d.regs.udyam.vis = 'public'; await db.business.update({ where: { id: biz.id }, data: { data: JSON.stringify(d) } });
  };
  const udyamRow = (p) => p.locator('li', { hasText: /^Udyam/ }).first();
  const request = async (p) => {
    await p.goto(`${B}/verification`);
    const row = udyamRow(p);
    await row.getByRole('button', { name: /Request verification|Request again|Upload a new document/ }).click();
    await row.locator('input[type=file]').setInputFiles({ name: 'udyam.pdf', mimeType: 'application/pdf', buffer: PDF });
    await row.locator('input[name=consent]').check(); await row.getByRole('button', { name: 'Send for verification' }).click();
    await udyamRow(p).getByText('Waiting for review').waitFor();
  };
  const passportBadge = async (p) => {
    if (!pp) return null;
    await p.goto(`${B}/p/${pp.slug}`); const html = await p.content();
    return html.includes('Udyam verified') ? 'verified' : html.includes('Udyam') ? 'self' : 'absent';
  };
  try {
    const m = await sign(L, { width: 1440, height: 1000 });
    await setNumber(m, NUM);
    await m.goto(`${B}/verification`); await m.getByRole('heading', { name: 'Verification', level: 1 }).waitFor();
    let row = udyamRow(m); await row.getByText('Self-declared').waitFor();
    // Consent and file checks
    await row.getByRole('button', { name: 'Request verification' }).click();
    await row.locator('input[type=file]').setInputFiles({ name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
    await row.getByRole('button', { name: 'Send for verification' }).click(); await row.getByText('Tick the box so BECCI officers can view the document.').waitFor();
    await row.locator('input[type=file]').setInputFiles({ name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
    await row.locator('input[name=consent]').check(); await row.getByRole('button', { name: 'Send for verification' }).click();
    await row.getByText('Documents must be PDF, JPG or PNG.').waitFor();
    ok((await db.verificationRequest.count({ where: { businessId: biz.id } })) === 0, 'invalid request stored');
    await m.screenshot({ path: `${out}/v-member-form.png`, fullPage: true });
    await request(m);
    await m.reload(); row = udyamRow(m); await row.getByText('Waiting for review').waitFor();
    const r1 = await db.verificationRequest.findFirst({ where: { businessId: biz.id }, orderBy: { createdAt: 'desc' } });
    ok(/^VER-\d{4}-\d{6}$/.test(r1.ref) && r1.status === 'submitted' && !r1.numberCt.includes('0012345'), 'request not stored as expected');
    await row.getByText(r1.ref).waitFor();
    await new Promise((r) => setTimeout(r, 1200));
    ok(await db.emailLog.findFirst({ where: { memberId: lak.id, template: 'verificationUpdate', entity: `verification:${r1.ref}:received` } }), 'received email not logged');
    ok(await passportBadge(m) !== 'verified', 'badge before approval');
    // Members cannot open the document
    ok((await m.request.get(`${B}/api/verification/${r1.id}/doc`)).status() === 403, 'member opened the document');
    console.log('member request OK');

    // Officer
    const actx = await b.newContext({ viewport: { width: 1440, height: 1000 } }); const a = await actx.newPage(); watch(a);
    await a.goto(`${B}/admin`); await a.waitForURL('**/admin/sign-in');
    await a.fill('#mobile', ADMIN); await a.getByRole('button', { name: 'Send code' }).click();
    await a.waitForURL('**/admin/sign-in?step=otp'); await a.fill('#code', '1234'); await a.getByRole('button', { name: 'Continue' }).click();
    await a.getByRole('heading', { name: /authenticator/ }).waitFor(); await a.fill('#totp', '000000'); await a.getByRole('button', { name: 'Verify and sign in' }).click(); await a.waitForURL(`${B}/admin`);
    await a.getByRole('link', { name: 'Verification' }).first().click(); await a.waitForURL('**/admin/verify');
    await a.getByRole('heading', { name: 'Verification centre' }).waitFor();
    await a.screenshot({ path: `${out}/v-admin-queue.png`, fullPage: true });
    await a.getByRole('link', { name: r1.ref }).click(); await a.waitForURL(`**/admin/verify/${r1.id}`);
    await a.getByText(NUM).first().waitFor(); await a.getByText('Same', { exact: true }).waitFor();
    const docRes = await a.request.get(`${B}/api/verification/${r1.id}/doc`);
    ok(docRes.status() === 200 && docRes.headers()['content-type'] === 'application/pdf', 'officer could not open the document');
    ok(await db.auditLog.findFirst({ where: { action: 'verification:view_doc', target: r1.ref } }), 'document view not audited');
    await a.screenshot({ path: `${out}/v-admin-review.png`, fullPage: true });
    // Ask for a new document: reason required
    await a.getByRole('radio', { name: /^Ask for a new document/ }).check(); await a.getByRole('button', { name: 'Save decision' }).click();
    await a.getByText('Write a reason the member can act on').waitFor();
    await a.fill('#note', 'The certificate is cut off at the bottom. Upload the full page.'); await a.getByRole('button', { name: 'Save decision' }).click();
    await a.getByText('The member was asked for a new document.').waitFor();
    console.log('officer asks for new document OK');

    // Member re-uploads
    await m.goto(`${B}/verification`); row = udyamRow(m);
    await row.getByText('New document needed').waitFor(); await row.getByText('The certificate is cut off at the bottom.').waitFor();
    await request(m);
    const r2 = await db.verificationRequest.findFirst({ where: { businessId: biz.id, status: 'submitted' } });
    ok(r2 && r2.id !== r1.id && (await db.verificationRequest.findUnique({ where: { id: r1.id } })).status === 'withdrawn', 're-upload did not replace the request');
    // Approve: confirmation required
    await a.goto(`${B}/admin/verify`); await a.getByRole('link', { name: r2.ref }).click(); await a.waitForURL(`**/admin/verify/${r2.id}`);
    await a.getByText(r1.ref).waitFor(); // earlier request listed
    await a.getByRole('radio', { name: /^Approve/ }).check(); await a.getByRole('button', { name: 'Save decision' }).click();
    await a.getByText('Confirm that you compared the document').waitFor();
    await a.getByLabel('I compared the document with the number and the business name.').check(); await a.getByRole('button', { name: 'Save decision' }).click();
    await a.getByText('Approved. The badge is on the member').waitFor();
    const d1 = JSON.parse((await db.business.findUnique({ where: { id: biz.id } })).data);
    ok(d1.regs.udyam.verified && d1.regs.udyam.verified.ref === r2.ref, 'badge not stored');
    ok(await db.auditLog.findFirst({ where: { action: 'verification:approve', target: r2.ref } }), 'approval not audited');
    const v = await b.newContext(); const vp = await v.newPage();
    if (pp) ok((await passportBadge(vp)) === 'verified', 'Passport does not show Udyam verified');
    await m.goto(`${B}/verification`); await udyamRow(m).getByText(/^Verified · /).waitFor();
    await m.screenshot({ path: `${out}/v-member-verified.png`, fullPage: true });
    // Same number re-saved keeps the badge
    await setNumber(m, NUM);
    await m.goto(`${B}/businesses/${biz.id}/registrations`); await m.getByText('Verified by BECCI').first().waitFor();
    console.log('approve and badge OK');

    // Withdraw the badge
    await a.reload(); await a.getByRole('heading', { name: 'Withdraw the badge' }).waitFor();
    await a.fill('#note', 'The Udyam registration was cancelled by the ministry.'); await a.getByRole('button', { name: 'Withdraw badge' }).click();
    await a.getByText('Badge withdrawn.', { exact: false }).waitFor();
    if (pp) ok((await passportBadge(vp)) === 'self', 'Passport still shows the badge after withdrawal');
    await m.goto(`${B}/verification`); row = udyamRow(m); await row.getByText('Badge withdrawn').waitFor();
    // Changed number blocks approval
    await request(m);
    const r3 = await db.verificationRequest.findFirst({ where: { businessId: biz.id, status: 'submitted' } });
    await setNumber(m, NUM2);
    await a.goto(`${B}/admin/verify/${r3.id}`); await a.getByText('Changed', { exact: true }).waitFor();
    await a.getByRole('radio', { name: /^Approve/ }).check(); await a.getByLabel('I compared the document with the number and the business name.').check();
    await a.getByRole('button', { name: 'Save decision' }).click(); await a.getByText('The number on the business changed after the request.', { exact: false }).waitFor();
    // Reject it
    await a.getByRole('radio', { name: /^Reject/ }).check(); await a.fill('#note', 'The number no longer matches the document.'); await a.getByRole('button', { name: 'Save decision' }).click();
    await a.getByText('Rejected. The member was emailed the reason.').waitFor();
    await a.goto(`${B}/admin/verify?q=closed`); await a.getByRole('link', { name: r3.ref }).waitFor();
    console.log('withdraw, changed number, reject OK');

    // 390 px
    await m.setViewportSize({ width: 390, height: 844 }); await m.goto(`${B}/verification`); await noH(m, 'member 390');
    await m.screenshot({ path: `${out}/v-member-390.png`, fullPage: true });
    await a.setViewportSize({ width: 390, height: 844 }); await a.goto(`${B}/admin/verify/${r2.id}`); await noH(a, 'admin detail 390');
    await a.goto(`${B}/admin/verify`); await noH(a, 'admin queue 390');
    ok(!errs.length, 'page errors: ' + errs.join(' | '));
    console.log('VERIFICATION PASS');
  } finally {
    await clean();
    await db.business.update({ where: { id: biz.id }, data: { data: original, visibility: originalVis } });
    if (pp) await db.passport.update({ where: { id: pp.id }, data: pp0 });
    await b.close(); await db.$disconnect();
  }
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
