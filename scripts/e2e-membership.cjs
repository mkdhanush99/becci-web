// Membership management end to end (local test data only; every change is restored):
// admin activation of an approved applicant (fee rule), payments with receipts, renewal, void, term correction,
// certificate and receipt PDFs with access control, member profile + card, daily job (expiry + reminders).
// Server must run with ALLOW_TEST_OTP=true EMAIL_TRANSPORT=capture CRON_SECRET=<s>; pass the same secret here.
// Usage: CRON_SECRET=<s> node scripts/e2e-membership.cjs <outdir>
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const B = 'http://localhost:3000';
const ok = (c, m) => { if (!c) throw new Error(m); };
const istToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
(async () => {
  if (process.env.APP_ENV === 'production') throw new Error('refusing to run against production');
  const out = process.argv[2] || '.'; fs.mkdirSync(out, { recursive: true });
  const CRON = process.env.CRON_SECRET; ok(CRON, 'set CRON_SECRET (same as the server)');
  const db = new PrismaClient();
  const APPLICANT = '9876500011', OTHER = '9876500013', ADMIN = '9999999999';
  const keep = ['status', 'statusNote', 'categoryId', 'memberNo', 'memberSince', 'validFrom', 'validUntil', 'certificateAt'];
  const pick = (m) => Object.fromEntries(keep.map((k) => [k, m[k]]));
  const A0 = await db.member.findUnique({ where: { mobile: APPLICANT } }), O0 = await db.member.findUnique({ where: { mobile: OTHER } });
  const cat2 = await db.category.findUnique({ where: { id: 2 } });
  const savedA = pick(A0), savedO = pick(O0);
  const pdfText = (buf) => { const f = `${out}/tmp.pdf`; fs.writeFileSync(f, buf); return execFileSync('pdftotext', [f, '-']).toString(); };
  await db.payment.deleteMany({ where: { memberId: A0.id } }); await db.membershipCertificate.deleteMany({ where: { memberId: A0.id } });
  await db.member.update({ where: { id: A0.id }, data: { status: 'APPROVED', categoryId: null, memberNo: null, memberSince: null, validFrom: null, validUntil: null, certificateAt: null } });
  await db.category.update({ where: { id: 2 }, data: { fee: 1500 } });
  await db.emailLog.deleteMany({ where: { memberId: O0.id, template: 'renewal' } }); // reminders from an earlier day's run
  await db.otp.deleteMany({ where: { mobile: { in: [APPLICANT, OTHER, ADMIN] } } });
  await db.member.updateMany({ where: { mobile: ADMIN }, data: { mfaSecret: '', mfaAt: null, mfaLastStep: 0, mfaFails: 0, mfaLockedUntil: null } });
  const b = await chromium.launch();
  const errs = [];
  const watch = (p) => { p.on('pageerror', (e) => errs.push(e.message)); };
  try {
    // Admin sign-in (mobile OTP + test authenticator code)
    const actx = await b.newContext({ viewport: { width: 1440, height: 1000 } }); const ap = await actx.newPage(); watch(ap);
    await ap.goto(`${B}/admin`); await ap.waitForURL('**/admin/sign-in');
    await ap.fill('#mobile', ADMIN); await ap.getByRole('button', { name: 'Send code' }).click();
    await ap.waitForURL('**/admin/sign-in?step=otp'); await ap.fill('#code', '1234'); await ap.getByRole('button', { name: 'Continue' }).click();
    await ap.getByRole('heading', { name: /Set up your authenticator|Enter your authenticator code/ }).waitFor();
    await ap.fill('#totp', '000000'); await ap.getByRole('button', { name: 'Verify and sign in' }).click(); await ap.waitForURL(`${B}/admin`);

    await ap.goto(`${B}/admin/members/${A0.id}?tab=membership`);
    await ap.getByRole('heading', { name: 'Activate membership' }).waitFor();
    // Fee rule: a fee-paying category cannot be activated without a joining payment or a waiver
    const actForm = ap.locator('form', { has: ap.getByRole('heading', { name: 'Activate membership' }) });
    await actForm.locator('select[name=categoryId]').selectOption('2');
    await actForm.getByRole('button', { name: 'Activate membership' }).click();
    await actForm.getByText(/has a fee of ₹1,500/).waitFor();
    // Record the joining payment (UTR required for UPI; the typed values survive the error)
    const payForm = ap.locator('form', { has: ap.getByRole('heading', { name: 'Record a payment received' }) });
    await payForm.locator('input[name=amount]').fill('1500');
    await payForm.locator('select[name=method]').selectOption('upi');
    await payForm.locator('select[name=purpose]').selectOption('joining');
    await payForm.locator('input[name=reference]').fill('12');
    await payForm.getByRole('button', { name: 'Record payment' }).click();
    await payForm.getByText('Enter the UTR, transaction or cheque number.').waitFor();
    ok((await payForm.locator('input[name=amount]').inputValue()) === '1500', 'amount lost after error');
    await payForm.locator('input[name=reference]').fill('UTR40211');
    await payForm.getByRole('button', { name: 'Record payment' }).click();
    await ap.getByText(/Payment recorded as BECCI-RCPT-\d{4}-\d{6}/).waitFor();
    // Activate
    await actForm.locator('select[name=categoryId]').selectOption('2');
    await actForm.getByRole('button', { name: 'Activate membership' }).click();
    await ap.getByText(/Membership activated: Networking Membership, membership number BECCI-[A-Z]{2}-\d{6}/).waitFor();
    let a1 = await db.member.findUnique({ where: { id: A0.id } });
    ok(a1.status === 'ACTIVE' && a1.memberNo && a1.validUntil && a1.certificateAt, 'activation incomplete');
    ok(a1.validFrom.toISOString().slice(0, 10) === istToday(), 'term does not start today');
    const expectedEnd = new Date(a1.validFrom); expectedEnd.setUTCMonth(expectedEnd.getUTCMonth() + 12); expectedEnd.setUTCDate(expectedEnd.getUTCDate() - 1);
    ok(a1.validUntil.getTime() === expectedEnd.getTime(), 'term is not 12 months');
    await ap.goto(`${B}/admin/members/${A0.id}?tab=membership`);
    await ap.getByTestId('ms-Membership no.').filter({ hasText: /BECCI-[A-Z]{2}-\d{6}/ }).waitFor();
    await ap.screenshot({ path: `${out}/admin-membership.png`, fullPage: true });
    console.log('activation OK', a1.memberNo);

    // Renewal with a payment: the next term follows the current one
    const pay2 = ap.locator('form', { has: ap.getByRole('heading', { name: 'Record a payment received' }) });
    await pay2.locator('input[name=amount]').fill('1500'); await pay2.locator('select[name=method]').selectOption('cash');
    await pay2.locator('select[name=purpose]').selectOption('renewal'); await pay2.locator('input[name=renew]').check();
    await pay2.getByRole('button', { name: 'Record payment' }).click();
    await ap.getByText(/and the membership renewed/).waitFor();
    const a2 = await db.member.findUnique({ where: { id: A0.id } });
    ok(a2.validFrom.getTime() === a1.validUntil.getTime() + 864e5, 'renewal does not start after the current term');
    const renewalPay = await db.payment.findFirst({ where: { memberId: A0.id, purpose: 'renewal' } });
    ok(renewalPay.periodFrom && renewalPay.periodTo, 'renewal payment has no period');
    console.log('renewal OK');

    // Void a payment (with reason)
    await ap.goto(`${B}/admin/members/${A0.id}?tab=membership`);
    await ap.getByRole('button', { name: 'Void…' }).first().click();
    const dlg = ap.getByRole('alertdialog'); await dlg.locator('textarea').fill('no');
    await dlg.getByRole('button', { name: 'Void record' }).click(); await dlg.getByText('Record why this payment record is void.').waitFor();
    await dlg.locator('textarea').fill('Entered twice by mistake'); await dlg.getByRole('button', { name: 'Void record' }).click();
    await dlg.waitFor({ state: 'detached' });
    const voided = await db.payment.findFirst({ where: { memberId: A0.id, voidedAt: { not: null } } });
    ok(voided && voided.voidReason === 'Entered twice by mistake', 'void not recorded');
    console.log('void OK');

    // Term correction needs a reason
    const cor = ap.locator('form', { has: ap.getByRole('heading', { name: 'Correct the term' }) });
    await cor.locator('input[name=reason]').fill('x'); await cor.getByRole('button', { name: 'Save term' }).click();
    await cor.getByText(/Record why the term is corrected/).waitFor();
    await cor.locator('input[name=reason]').fill('Migrated from the paper register'); await cor.getByRole('button', { name: 'Save term' }).click();
    await ap.getByText('Term corrected.').waitFor();
    ok(await db.auditLog.findFirst({ where: { action: 'membership:correct_term', target: A0.id } }), 'correction not audited');

    // PDFs as admin
    const rec = await actx.request.get(`${B}/api/membership/receipt/${voided.id}`);
    ok(rec.status() === 200 && rec.headers()['content-type'] === 'application/pdf', 'receipt pdf');
    const rt = pdfText(await rec.body()); ok(rt.includes(voided.receiptNo) && rt.includes('Voided') && rt.includes('not a tax invoice'), 'receipt content');
    const cert = await actx.request.get(`${B}/api/membership/certificate?member=${A0.id}`);
    ok(cert.status() === 200, 'certificate pdf (admin)');
    const ct = pdfText(await cert.body()); ok(ct.includes(A0.name) && /BECCI-[A-Z]{2}-\d{6}/.test(ct) && ct.includes(`-${String(a1.memberNo % 1e6).padStart(6, "0")}`) && /valid until/i.test(ct), 'certificate content');
    console.log('admin PDFs OK');

    // Member side
    const sign = async (mobile, vp) => {
      const ctx = await b.newContext({ viewport: vp }); const p = await ctx.newPage(); watch(p);
      await p.goto(`${B}/sign-in`); await p.fill('#mobile', mobile); await p.getByRole('button', { name: 'Send code' }).click(); await p.waitForURL('**/verify-otp**');
      await p.getByLabel('Verification code').fill('1234'); await p.getByRole('button', { name: 'Verify and continue' }).click(); await p.waitForURL('**/dashboard');
      return { ctx, p };
    };
    const me = await sign(APPLICANT, { width: 1440, height: 1000 });
    await me.p.goto(`${B}/profile`);
    await me.p.getByTestId('valid-until').filter({ hasText: /\d{4}/ }).waitFor();
    await me.p.getByRole('link', { name: 'Membership certificate' }).waitFor();
    await me.p.getByText(voided.receiptNo).waitFor();
    await me.p.screenshot({ path: `${out}/member-profile.png`, fullPage: true });
    ok((await me.ctx.request.get(`${B}/api/membership/certificate`)).status() === 200, 'member certificate');
    ok((await me.ctx.request.get(`${B}/api/membership/receipt/${renewalPay.id}`)).status() === 200, 'member receipt');
    await me.p.goto(`${B}/profile/card`); await me.p.waitForTimeout(2600);
    ok(/Valid until/.test(await me.p.locator('section[aria-labelledby="mc-title"]').innerText()), 'card has no validity');
    await me.p.screenshot({ path: `${out}/member-card.png` });
    // Someone else, and nobody: no access
    const other = await sign(OTHER, { width: 1280, height: 900 });
    ok((await other.ctx.request.get(`${B}/api/membership/receipt/${renewalPay.id}`)).status() === 404, 'other member reached a receipt');
    ok((await other.ctx.request.get(`${B}/api/membership/certificate?member=${A0.id}`)).status() === 404, 'other member reached a certificate');
    const anon = (await b.newContext()).request;
    ok((await anon.get(`${B}/api/membership/receipt/${renewalPay.id}`)).status() === 404, 'anonymous receipt');
    console.log('member side and access OK');

    // Daily job: expiry and reminders
    ok((await anon.get(`${B}/api/cron/membership`)).status() === 403, 'cron without secret');
    const t = new Date(`${istToday()}T00:00:00.000Z`);
    await db.member.update({ where: { id: A0.id }, data: { validUntil: new Date(t.getTime() - 864e5) } });
    await db.member.update({ where: { id: O0.id }, data: { status: 'ACTIVE', validUntil: new Date(t.getTime() + 30 * 864e5) } });
    const job = await (await anon.get(`${B}/api/cron/membership`, { headers: { authorization: `Bearer ${CRON}` } })).json();
    ok(job.expired >= 1 && job.reminders >= 1, 'job result ' + JSON.stringify(job));
    ok((await db.member.findUnique({ where: { id: A0.id } })).status === 'EXPIRED', 'not expired');
    await new Promise((r) => setTimeout(r, 1500));
    ok(await db.emailLog.findFirst({ where: { memberId: O0.id, template: 'renewal' } }), 'renewal reminder not queued');
    const again = await (await anon.get(`${B}/api/cron/membership`, { headers: { authorization: `Bearer ${CRON}` } })).json();
    ok(again.expired === 0, 'expired twice');
    await new Promise((r) => setTimeout(r, 1500));
    ok((await db.emailLog.count({ where: { memberId: O0.id, template: 'renewal' } })) === 1, 'duplicate reminder');
    // Expired member can be renewed without payment only with a reason (fee category)
    await ap.goto(`${B}/admin/members/${A0.id}?tab=membership`);
    const ren = ap.locator('form', { has: ap.getByRole('heading', { name: 'Renew without a payment' }) });
    await ren.getByRole('button', { name: 'Renew membership' }).click(); await ren.getByText(/fee is ₹1,500/).waitFor();
    await ren.locator('input[name=reason]').fill('Fee waived by the committee'); await ren.getByRole('button', { name: 'Renew membership' }).click();
    await ap.getByText(/Renewed until/).waitFor();
    ok((await db.member.findUnique({ where: { id: A0.id } })).status === 'ACTIVE', 'renew did not reactivate');
    console.log('daily job and expired renewal OK');

    // Dashboard and audit names
    await ap.goto(`${B}/admin`); await ap.getByText('Renewals due').waitFor();
    await ap.goto(`${B}/admin/audit?action=membership`); await ap.getByText('Payment recorded').first().waitFor();
    ok(!errs.length, 'page errors: ' + errs.join(' | '));
    console.log('MEMBERSHIP PASS');
  } finally {
    await db.payment.deleteMany({ where: { memberId: A0.id } }); await db.membershipCertificate.deleteMany({ where: { memberId: A0.id } });
    await db.member.update({ where: { id: A0.id }, data: savedA });
    await db.member.update({ where: { id: O0.id }, data: savedO });
    await db.category.update({ where: { id: 2 }, data: { fee: cat2.fee } });
    await b.close(); await db.$disconnect();
  }
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
