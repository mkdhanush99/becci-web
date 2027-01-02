// Getting paid directly: UPI QR on the invoice and PDF, private payment link, customer "I've paid" report
// with UTR, member confirm / reject, part payments, record cash, remove, paid / cancelled states, rate limits,
// bad tokens, email "Pay" button, audit, phone layout. Money never passes through BECCI.
// Run after e2e-invoices (uses its business details and customer). Needs a server started with
// ALLOW_TEST_OTP=true EMAIL_TRANSPORT=capture EMAIL_CAPTURE_DIR=<dir>.
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const fs = require('fs');
const { execFileSync } = require('child_process');
const B = 'http://localhost:3000';
const ok = (c, m) => { if (!c) throw new Error(m); };
const DIR = process.env.EMAIL_CAPTURE_DIR;
const T0 = Date.now();
const mails = () => (DIR && fs.existsSync(DIR) ? fs.readdirSync(DIR).filter((f) => fs.statSync(`${DIR}/${f}`).mtimeMs >= T0).map((f) => JSON.parse(fs.readFileSync(`${DIR}/${f}`, 'utf8'))) : []);
const waitMail = async (pred, what) => { for (let i = 0; i < 40; i++) { const m = mails().find(pred); if (m) return m; await new Promise((r) => setTimeout(r, 250)); } throw new Error(`no captured email: ${what}`); };
const today = () => new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10);
const UPI = 'priyarao@okhdfcbank';

async function signIn(b, mobile, vp = { width: 1440, height: 1000 }) {
  const ctx = await b.newContext({ viewport: vp, acceptDownloads: true });
  const p = await ctx.newPage();
  await p.goto(`${B}/sign-in`); await p.waitForLoadState('networkidle'); await p.fill('#mobile', mobile);
  await p.getByRole('button', { name: 'Send code' }).click(); await p.waitForURL('**/verify-otp**');
  await p.getByLabel('Verification code').fill('1234'); await p.getByRole('button', { name: 'Verify and continue' }).click();
  await p.waitForURL((u) => !u.pathname.startsWith('/verify-otp'));
  return { ctx, p };
}

(async () => {
  if (process.env.APP_ENV === 'production') throw new Error('refusing to run against production');
  ok(DIR, 'set EMAIL_CAPTURE_DIR to match the server');
  const out = process.argv[2] || '.';
  const db = new PrismaClient();
  const me = await db.member.findUnique({ where: { mobile: '9876500013' } });
  const prof = await db.invoiceProfile.findUnique({ where: { memberId: me.id } });
  ok(prof && prof.businessName, 'run e2e-invoices first (business details missing)');
  const cust = await db.invoiceCustomer.findFirst({ where: { memberId: me.id, email: 'buyer@kaveri.example.in' } });
  ok(cust, 'run e2e-invoices first (customer missing)');
  const since = new Date();
  await db.invoiceProfile.update({ where: { memberId: me.id }, data: { upiId: UPI, accent: 'becci' } });
  // A ₹1,000 + 18% intra-state draft (₹1,180), issued through the UI below.
  const d = new Date(`${today()}T00:00:00+05:30`);
  const draft = await db.invoice.create({ data: {
    memberId: me.id, customerId: cust.id, invoiceDate: d, dueDate: new Date(d.getTime() + 15 * 864e5), placeOfSupply: prof.stateCode,
    subtotal: 100000, taxable: 100000, cgst: 9000, sgst: 9000, total: 118000,
    items: { create: [{ position: 0, description: 'Cotton saree (handloom)', hsn: '5208', qtyMilli: 1000, rate: 100000, gstRate: 1800, gross: 100000, taxable: 100000, cgst: 9000, sgst: 9000, amount: 118000 }] },
  } });
  const id = draft.id;
  const b = await chromium.launch();
  const errs = [];
  try {
    const { ctx, p } = await signIn(b, '9876500013');
    p.on('pageerror', (e) => errs.push(e.message));

    // 1. Issue → private link + UPI QR for the exact balance.
    await p.goto(`${B}/invoices/${id}`);
    await p.getByRole('button', { name: 'Issue invoice' }).click();
    await p.locator('[role=dialog]').getByRole('button', { name: /^Issue for/ }).click();
    await p.waitForURL('**issued=1');
    const inv = await db.invoice.findUnique({ where: { id } });
    ok(inv.number && /^[A-Za-z0-9_-]{20,}$/.test(inv.payToken || ''), 'no pay token on issue');
    await p.locator('[data-pay-qr] img[data-qr]').waitFor();
    ok((await p.locator('[data-pay-qr]').innerText()).includes(`₹1,180.00 to ${UPI}`), 'sheet QR text');
    const link = await p.locator('[data-paylink]').inputValue();
    ok(link.endsWith(`/pay/${inv.payToken}`), `pay link ${link}`);
    ok((await p.locator('[data-pay-summary]').innerText()).includes('balance due ₹1,180.00'), 'summary');
    const pdf = await ctx.request.get(`${B}/invoices/${id}/pdf`);
    fs.writeFileSync(`${out}/pay-invoice.pdf`, await pdf.body());
    const txt = execFileSync('pdftotext', ['-layout', `${out}/pay-invoice.pdf`, '-']).toString();
    ok(txt.includes('SCAN TO PAY WITH ANY UPI APP') && txt.includes(UPI) && txt.includes(`/pay/${inv.payToken}`), 'PDF scan-to-pay block');
    execFileSync('pdftoppm', ['-png', '-r', '60', '-f', '1', '-l', '1', `${out}/pay-invoice.pdf`, `${out}/pay-invoice`]);
    console.log('issue + QR OK');

    // 2. Customer opens the link (no BECCI account, no cookies).
    const cctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
    const c = await cctx.newPage();
    c.on('pageerror', (e) => errs.push(e.message));
    const res = await c.goto(`${B}/pay/${inv.payToken}`);
    ok(res.status() === 200, `pay page ${res.status()}`);
    ok((await c.locator('[data-pay-page]').getAttribute('data-pay-page')) === 'open', 'pay state');
    ok((await c.locator('[data-pay-due]').getAttribute('data-pay-due')) === '118000', 'due');
    ok((await c.locator('[data-pay-number]').innerText()) === inv.number, 'number');
    const upi = new URL((await c.locator('[data-upi-link]').getAttribute('href')).replace('upi://pay', 'http://x/pay'));
    ok(upi.searchParams.get('pa') === UPI && upi.searchParams.get('am') === '1180.00' && upi.searchParams.get('cu') === 'INR' && upi.searchParams.get('tn') === `Invoice ${inv.number}`, `upi uri ${upi}`);
    ok((await c.locator('[data-direct-note]').innerText()).includes('BECCI does not receive, hold or refund this money'), 'direct note');
    ok(await c.locator('meta[name="robots"][content*="noindex"]').count(), 'noindex');
    ok(await c.locator('meta[name="referrer"][content="no-referrer"]').count(), 'no-referrer');
    ok(!(await c.content()).includes(me.mobile) && !(await c.content()).includes(me.id), 'member id or mobile leaked on pay page');
    const cpdf = await cctx.request.get(`${B}/pay/${inv.payToken}/pdf`);
    ok(cpdf.status() === 200 && cpdf.headers()['content-type'] === 'application/pdf' && cpdf.headers()['x-robots-tag'].includes('noindex'), 'customer pdf');
    await c.screenshot({ path: `${out}/pay-page.png`, fullPage: true });
    console.log('pay page OK');

    // 3. Bad tokens.
    ok((await cctx.request.get(`${B}/pay/${inv.payToken.slice(0, -2)}xx`)).status() === 404, 'bad token page');
    ok((await cctx.request.get(`${B}/pay/short`)).status() === 404, 'short token');
    ok((await cctx.request.get(`${B}/pay/${inv.payToken.slice(0, -2)}xx/pdf`)).status() === 404, 'bad token pdf');
    console.log('bad tokens OK');

    // 4. Customer reports a payment: validation, then success, then duplicate.
    await c.fill('#r-ref', '12');
    await c.getByRole('button', { name: 'I have paid' }).click();
    await c.getByText('Enter the UPI transaction ID (UTR)').waitFor();
    await c.fill('#r-amount', '2000');
    await c.fill('#r-ref', '412345678901');
    await c.getByRole('button', { name: 'I have paid' }).click();
    await c.getByText('The balance due is ₹1180.00.').waitFor();
    await c.fill('#r-amount', '1180');
    await c.fill('#r-name', 'Kaveri Stores');
    await c.getByRole('button', { name: 'I have paid' }).click();
    await c.getByText('Thank you. We have told the business.').waitFor();
    const rep1 = await db.invoicePayment.findFirst({ where: { invoiceId: id, reference: '412345678901' } });
    ok(rep1 && rep1.status === 'pending' && rep1.source === 'customer' && rep1.amount === 118000 && rep1.payerName === 'Kaveri Stores' && rep1.ipHash.length === 24, 'report stored');
    ok(!(await db.invoice.findUnique({ where: { id } })).paidAt, 'a report must not mark paid');
    ok(await db.notification.findFirst({ where: { memberId: me.id, title: `Payment reported on ${inv.number}`, createdAt: { gte: since } } }), 'member not notified');
    await c.reload();
    await c.getByText('Payment reported', { exact: true }).waitFor();
    await c.fill('#r-ref', '412345678901'); await c.fill('#r-amount', '1180');
    await c.getByRole('button', { name: 'I have paid' }).click();
    await c.getByText('This reference has already been reported for this invoice.').waitFor();
    console.log('customer report OK');

    // 5. Member sees it in the list and rejects it (not in their account).
    await p.goto(`${B}/invoices`);
    await p.locator(`[data-invoice-row="${inv.number}"] [data-reported-badge]`).waitFor();
    await p.goto(`${B}/invoices/${id}`);
    await p.locator('[data-report="412345678901"]').getByRole('button', { name: 'Not received' }).click();
    await p.getByText('Report rejected').waitFor();
    ok((await db.invoicePayment.findUnique({ where: { id: rep1.id } })).status === 'rejected', 'reject');
    console.log('reject OK');

    // 6. Customer reports a part payment of ₹500 → member confirms → part paid, ₹680 due, UPI amount follows.
    await c.reload();
    await c.fill('#r-amount', '500'); await c.fill('#r-ref', 'AXIS000777123'); await c.selectOption('#r-method', 'bank');
    await c.getByRole('button', { name: 'I have paid' }).click();
    await c.getByText('Thank you. We have told the business.').waitFor();
    await p.reload();
    await p.locator('[data-report="AXIS000777123"]').getByRole('button', { name: 'Confirm received' }).click();
    await p.getByText('Payment confirmed').waitFor();
    await p.locator('[data-total-row="Received"]').waitFor();
    ok((await p.locator('[data-balance]').getAttribute('data-balance')) === '68000', 'balance after part payment');
    ok((await p.locator('[data-pay-summary]').innerText()).includes('Received ₹500.00'), 'received summary');
    await p.goto(`${B}/invoices`);
    ok((await p.locator(`[data-invoice-row="${inv.number}"]`).getAttribute('data-status')) === 'partial', 'part paid status');
    ok((await p.locator(`[data-invoice-row="${inv.number}"]`).innerText()).includes('Part paid'), 'part paid label');
    await c.reload();
    ok((await c.locator('[data-pay-due]').getAttribute('data-pay-due')) === '68000', 'pay page due after part payment');
    ok((await c.locator('[data-upi-link]').getAttribute('href')).includes('am=680.00'), 'UPI amount after part payment');
    console.log('part payment OK');

    // 7. Rate limit: 5 customer reports per invoice per day.
    for (let i = 0; i < 3; i++) await db.invoicePayment.create({ data: { invoiceId: id, amount: 100, paidOn: d, reference: `FILL${i}XYZ`, source: 'customer', status: 'rejected', ipHash: 'x'.repeat(24) } });
    await c.fill('#r-amount', '10'); await c.fill('#r-ref', 'LIMIT0000001');
    await c.getByRole('button', { name: 'I have paid' }).click();
    await c.getByText('Too many reports. Please contact the business directly.').waitFor();
    await db.invoicePayment.deleteMany({ where: { invoiceId: id, reference: { startsWith: 'FILL' } } });
    console.log('rate limit OK');

    // 8. Cancel is blocked while payments are recorded.
    await p.goto(`${B}/invoices/${id}`);
    await p.getByRole('button', { name: 'Cancel invoice' }).click();
    await p.fill('#cancel-why', 'Order cancelled by customer');
    await p.locator('[role=alertdialog]').getByRole('button', { name: 'Cancel invoice' }).click();
    await p.getByText('Payments are recorded on this invoice.').waitFor();
    await p.keyboard.press('Escape');
    console.log('cancel guard OK');

    // 9. Member records the rest in cash → paid in full; pay page shows paid.
    await p.reload();
    await p.getByRole('button', { name: 'Record a payment' }).click();
    ok((await p.locator('#rp-amt').inputValue()) === '680.00', 'record prefill');
    await p.fill('#rp-amt', '700');
    await p.locator('[role=dialog]').getByRole('button', { name: 'Record payment' }).click();
    await p.getByText('That is more than the balance due').waitFor();
    await p.fill('#rp-amt', '680'); await p.selectOption('#rp-how', 'cash'); await p.fill('#rp-ref', 'Receipt 41');
    await p.locator('[role=dialog]').getByRole('button', { name: 'Record payment' }).click();
    await p.getByText('Payment recorded').waitFor();
    const paid = await db.invoice.findUnique({ where: { id } });
    ok(paid.paidAt, 'not paid after full payment');
    await p.locator('[data-paid-line]').getByText(/Paid on/).waitFor();
    ok((await p.locator('[data-pay-qr]').count()) === 0 && (await p.locator('[data-paylink-box]').count()) === 0, 'QR / link still shown on a paid invoice');
    await c.reload();
    ok((await c.locator('[data-pay-page]').getAttribute('data-pay-page')) === 'paid', 'pay page paid');
    ok((await c.locator('[data-upi-link]').count()) === 0 && (await c.locator('[data-report-form]').count()) === 0, 'pay options on a paid invoice');
    console.log('paid in full OK');

    // 10. Remove the cash entry → unpaid again with ₹680 due.
    await p.locator('[data-payment="68000"]').getByRole('button', { name: 'Remove' }).click();
    await p.locator('[role=alertdialog]').getByRole('button', { name: 'Remove payment' }).click();
    await p.getByText('Payment removed').waitFor();
    ok(!(await db.invoice.findUnique({ where: { id } })).paidAt, 'still paid after removing a payment');
    ok(await p.locator('[data-balance="68000"]').waitFor({ timeout: 10000 }).then(() => true, () => false), 'balance after remove');
    console.log('remove OK');

    // 11. Email has a Pay button to the private link.
    await p.getByRole('button', { name: 'Email to customer' }).click();
    await p.locator('[role=dialog]').getByRole('button', { name: 'Send invoice' }).click();
    await p.getByText('Invoice emailed to buyer@kaveri.example.in').waitFor();
    const mail = await waitMail((x) => x.template === 'invoiceToCustomer' && x.subject.includes(inv.number), 'invoice email');
    ok(mail.html.includes(`/pay/${inv.payToken}`) && mail.html.includes('Pay ₹680.00') && mail.html.includes('BECCI does not collect or hold it'), 'email pay button');
    console.log('email OK');

    // 12. Mark unpaid clears payments; then cancel → pay page says cancelled.
    await p.getByRole('button', { name: 'Mark as paid' }).click();
    await p.selectOption('#paid-how', 'bank');
    await p.locator('[role=dialog]').getByRole('button', { name: 'Mark as paid' }).click();
    await p.getByText('Marked as paid').waitFor();
    const last = await db.invoicePayment.findFirst({ where: { invoiceId: id, status: 'confirmed', source: 'member' }, orderBy: { createdAt: 'desc' } });
    ok(last.method === 'bank' && last.amount === 68000, 'mark paid records the balance');
    await p.getByRole('button', { name: 'Mark as unpaid' }).click();
    await p.locator('[role=dialog]').getByRole('button', { name: 'Mark as unpaid' }).click();
    await p.getByText('Marked as unpaid').waitFor();
    ok((await db.invoicePayment.count({ where: { invoiceId: id, status: 'confirmed' } })) === 0, 'unpaid keeps payments');
    await p.getByRole('button', { name: 'Cancel invoice' }).click();
    await p.fill('#cancel-why', 'Order cancelled by customer');
    await p.locator('[role=alertdialog]').getByRole('button', { name: 'Cancel invoice' }).click();
    await p.getByText('Invoice cancelled').waitFor();
    await c.reload();
    ok((await c.locator('[data-pay-page]').getAttribute('data-pay-page')) === 'cancelled', 'pay page cancelled');
    ok((await c.locator('[data-report-form]').count()) === 0, 'report form on cancelled invoice');
    console.log('cancelled OK');

    // 13. Audit.
    for (const a of ['invoice.payment_reported', 'invoice.payment_reject', 'invoice.payment_confirm', 'invoice.payment_record', 'invoice.payment_remove']) {
      ok(await db.auditLog.findFirst({ where: { action: a, at: { gte: since } } }), `not audited: ${a}`);
    }
    console.log('audit OK');

    // 14. Phone layout.
    const ph = await (await b.newContext({ viewport: { width: 390, height: 844 }, storageState: await ctx.storageState() })).newPage();
    ph.on('pageerror', (e) => errs.push(e.message));
    // A fresh open invoice for the phone view of the pay page.
    await db.invoice.update({ where: { id }, data: { cancelledAt: null, cancelReason: '' } });
    for (const path of [`/pay/${inv.payToken}`, `/invoices/${id}`]) {
      await ph.goto(`${B}${path}`); await ph.waitForLoadState('networkidle');
      ok(await ph.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `horizontal scroll on phone: ${path}`);
    }
    await ph.goto(`${B}/pay/${inv.payToken}`); await ph.screenshot({ path: `${out}/pay-page-mobile.png`, fullPage: true });
    await ph.goto(`${B}/invoices/${id}`); await ph.screenshot({ path: `${out}/pay-member-mobile.png`, fullPage: true });
    await db.invoice.update({ where: { id }, data: { cancelledAt: new Date(), cancelReason: 'Order cancelled by customer' } });
    ok(errs.length === 0, `page errors: ${errs.join(' | ')}`);
    console.log('mobile OK');
    console.log('PAY PASS');
  } catch (e) {
    console.log('FAIL', e.message);
    process.exitCode = 1;
  } finally {
    await b.close();
    await db.$disconnect();
  }
})();
