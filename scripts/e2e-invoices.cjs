// GST invoicing end to end: business details (GSTIN check), customers, drafts (edit/delete), validation,
// issue with per-year numbering, CGST+SGST vs IGST, discounts, round-off, PDF download, print, email with PDF,
// paid/unpaid, history search and filters, access control, audit, phone layout.
// Needs a server started with ALLOW_TEST_OTP=true EMAIL_TRANSPORT=capture EMAIL_CAPTURE_DIR=<dir>.
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const fs = require('fs');
const B = 'http://localhost:3000';
const ok = (c, m) => { if (!c) throw new Error(m); };
const DIR = process.env.EMAIL_CAPTURE_DIR;
const T0 = Date.now();
const mails = () => (DIR && fs.existsSync(DIR) ? fs.readdirSync(DIR).filter((f) => fs.statSync(`${DIR}/${f}`).mtimeMs >= T0).map((f) => JSON.parse(fs.readFileSync(`${DIR}/${f}`, 'utf8'))) : []);
const waitMail = async (pred, what) => { for (let i = 0; i < 40; i++) { const m = mails().find(pred); if (m) return m; await new Promise((r) => setTimeout(r, 250)); } throw new Error(`no captured email: ${what}`); };
const CH = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const gstin = (s14) => { let sum = 0; for (let i = 0; i < 14; i++) { const p = CH.indexOf(s14[i]) * (i % 2 ? 2 : 1); sum += Math.floor(p / 36) + (p % 36); } return s14 + CH[(36 - (sum % 36)) % 36]; };
const IST = 5.5 * 36e5;
const fy = (() => { const d = new Date(Date.now() + IST); const y = d.getUTCFullYear(), m = d.getUTCMonth() + 1; const s = m >= 4 ? y : y - 1; return `${String(s).slice(2)}-${String((s + 1) % 100).padStart(2, '0')}`; })();
const money = (p) => `₹${Math.floor(p / 100).toLocaleString('en-IN')}.${String(p % 100).padStart(2, '0')}`;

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
  const other = await db.member.findUnique({ where: { mobile: '9876500011' } });
  ok(me.status === 'ACTIVE', 'test member 9876500013 must be ACTIVE (run e2e-email first)');
  // Clean slate for this member's invoicing data.
  await db.invoice.deleteMany({ where: { memberId: me.id } });
  await db.invoiceCustomer.deleteMany({ where: { memberId: me.id } });
  await db.invoiceCounter.deleteMany({ where: { memberId: me.id } });
  await db.invoiceProfile.deleteMany({ where: { memberId: me.id } });
  await db.otp.deleteMany({ where: { mobile: { in: ['9876500013', '9876500011'] } } });
  await db.emailSuppression.deleteMany({ where: { email: { in: ['accounts@anand.example.in', 'buyer@kaveri.example.in'] } } });
  const since = new Date();
  const MY = gstin('36AABCP1234K1Z'), KA = gstin('29AAACK5678M1Z');
  const b = await chromium.launch();
  const errs = [];
  try {
    // Signed out: PDF refused.
    ok((await (await b.newContext()).request.get(`${B}/invoices/x/pdf`)).status() === 401, 'pdf without sign-in not refused');

    const { ctx, p } = await signIn(b, '9876500013');
    p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(`${B}/dashboard`);
    await p.getByRole('link', { name: 'Invoices', exact: true }).first().click(); await p.waitForURL('**/invoices');
    await p.getByText('Add your business details to issue invoices').waitFor();
    await p.getByText('No invoices yet').waitFor();
    console.log('empty state OK');

    // 1. Business details: live GSTIN check, then save.
    await p.getByRole('link', { name: 'Business details' }).first().click(); await p.waitForURL('**/invoices/settings');
    await p.fill('#businessName', 'Priya Rao Textiles');
    await p.fill('#gstin', MY.slice(0, 14) + (MY[14] === 'A' ? 'B' : 'A'));
    await p.getByText('The last character does not match').waitFor();
    await p.fill('#gstin', MY);
    ok((await p.locator('#stateCode').inputValue()) === '36', 'state not taken from GSTIN');
    await p.fill('#pan', 'ABCDE1234F');
    await p.fill('#address', '12-3-45, Begumpet');
    await p.fill('#city', 'Hyderabad'); await p.fill('#pincode', '500016');
    await p.fill('#email', 'billing@priyatextiles.example.in');
    await p.fill('#prefix', 'pr');
    await p.fill('#dueDays', '10');
    await p.getByText('Teal').click();
    await p.fill('#bankName', 'State Bank of India'); await p.fill('#bankAccount', '12345678901'); await p.fill('#bankIfsc', 'SBIN0001234'); await p.fill('#upiId', 'priya@sbi');
    await p.fill('#terms', 'Goods once sold will not be taken back.');
    await p.getByRole('button', { name: 'Save business details' }).click();
    await p.getByText('This PAN does not match the PAN inside your GSTIN.').waitFor();
    ok((await p.locator('#businessName').inputValue()) === 'Priya Rao Textiles', 'typed values lost after error');
    await p.fill('#pan', MY.slice(2, 12));
    await p.getByRole('button', { name: 'Save business details' }).click();
    await p.getByText('Business details saved').waitFor();
    const prof = await db.invoiceProfile.findUnique({ where: { memberId: me.id } });
    ok(prof && prof.gstin === MY && prof.prefix === 'PR' && prof.accent === 'teal' && prof.stateCode === '36', 'profile not saved');
    console.log('business details OK');

    // 2. New invoice, intra-state (Telangana → Telangana): CGST + SGST, discount, fractional quantity.
    await p.goto(`${B}/invoices/new`);
    await p.fill('#cust-name', 'Anand Traders');
    await p.selectOption('#cust-stateCode', '36');
    await p.fill('#cust-address', 'Plot 7, Ameerpet'); await p.fill('#cust-city', 'Hyderabad');
    await p.fill('#cust-email', 'accounts@anand.example.in');
    ok((await p.locator('#placeOfSupply').inputValue()) === '36', 'place of supply did not follow customer');
    await p.fill('#it0-desc', 'Cotton shirting fabric');
    await p.fill('#it0-hsn', '52'); // invalid on purpose
    await p.fill('#it0-qty', '2'); await p.fill('#it0-rate', '500'); await p.fill('#it0-disc', '10');
    await p.selectOption('#it0-gst', '500');
    await p.getByRole('button', { name: 'Add item' }).click();
    await p.fill('#it1-desc', 'Tailoring service');
    await p.selectOption('#it1-kind', 'service');
    await p.fill('#it1-hsn', '998821'); await p.fill('#it1-qty', '1.5'); await p.selectOption('#it1-unit', 'HRS'); await p.fill('#it1-rate', '333.33');
    await p.selectOption('#it1-gst', '1800');
    // Expected: line1 gross 100000, disc 10000, taxable 90000, cgst=sgst 2250 → 94500.
    // line2 gross round(1.5×33333)=50000 (49999.5→50000), taxable 50000, cgst=sgst 4500 → 59000. Sum 153500 → total 153500.
    await p.waitForFunction(() => document.querySelector('[data-editor-total]')?.getAttribute('data-editor-total') === '153500');
    ok((await p.locator('[data-editor-totals] [data-row="CGST"]').innerText()).includes('67.50'), 'editor CGST wrong');
    ok(await p.getByText('Intra-state supply · CGST + SGST').isVisible(), 'intra-state label');
    // Save and issue → HSN error.
    await p.getByRole('button', { name: 'Save and issue' }).click();
    await p.locator('[role=dialog]').getByRole('button', { name: /^Issue for/ }).click();
    await p.getByText('An HSN code has 4, 6 or 8 digits.').waitFor();
    // Save as draft instead (lenient) → edit page.
    await p.fill('#it0-hsn', '5208');
    await p.getByRole('button', { name: 'Save draft' }).click();
    await p.waitForURL('**/edit?saved=1');
    const draftId = p.url().split('/invoices/')[1].split('/')[0];
    const d1 = await db.invoice.findUnique({ where: { id: draftId }, include: { items: true } });
    ok(d1.status === 'draft' && d1.number === null && d1.total === 153500 && d1.cgst === 6750 && d1.sgst === 6750 && d1.igst === 0 && d1.discount === 10000 && d1.items.length === 2, `draft wrong ${JSON.stringify({ t: d1.total, c: d1.cgst })}`);
    console.log('draft + live calculation OK');

    // Draft view: DRAFT label, PDF downloads, no email button.
    await p.goto(`${B}/invoices/${draftId}`);
    await p.getByText('DRAFT INVOICE', { exact: true }).waitFor();
    ok((await p.getByRole('button', { name: 'Email to customer' }).count()) === 0, 'email offered for a draft');
    const [dl0] = await Promise.all([p.waitForEvent('download'), p.getByRole('link', { name: 'Download PDF' }).click()]);
    ok(fs.readFileSync(await dl0.path()).subarray(0, 5).toString() === '%PDF-', 'draft pdf invalid');
    // Edit the draft: change quantity, save.
    await p.getByRole('link', { name: 'Edit draft' }).click(); await p.waitForURL('**/edit');
    await p.fill('#it0-qty', '3');
    await p.getByRole('button', { name: 'Save draft' }).click();
    await p.getByText('Draft saved').first().waitFor();
    // line1 gross 150000, disc 15000, taxable 135000, tax 3375×2 → 141750; total 141750+59000 = 200750 → round 200800 (+0.50).
    let d1b = await db.invoice.findUnique({ where: { id: draftId } });
    for (let i = 0; i < 20 && d1b.total !== 200800; i++) { await new Promise((r) => setTimeout(r, 200)); d1b = await db.invoice.findUnique({ where: { id: draftId } }); }
    ok(d1b.total === 200800 && d1b.roundOff === 50, `edited draft ${d1b.total} ${d1b.roundOff}`);
    console.log('draft edit + round-off OK');

    // Issue from the editor.
    await p.getByRole('button', { name: 'Save and issue' }).click();
    await p.locator('[role=dialog]').getByRole('button', { name: /^Issue for/ }).click();
    await p.waitForURL('**?issued=1');
    const n1 = `PR/${fy}/0001`;
    await p.getByText(`Invoice ${n1} issued`).waitFor();
    const i1 = await db.invoice.findUnique({ where: { id: draftId } });
    ok(i1.status === 'issued' && i1.number === n1 && i1.fy.endsWith(fy.slice(3)) && JSON.parse(i1.seller).gstin === MY && JSON.parse(i1.buyer).name === 'Anand Traders', 'issue wrong');
    ok((await p.locator('[data-total-row="CGST"]').count()) === 1 && (await p.locator('[data-total-row="IGST"]').count()) === 0, 'intra-state sheet should show CGST');
    ok((await p.locator('[data-grand-total]').getAttribute('data-grand-total')) === '200800', 'sheet total');
    ok((await p.locator('[data-words]').innerText()) === 'Rupees Two Thousand Eight Only', `words ${await p.locator('[data-words]').innerText()}`);
    ok((await p.locator('[data-fact="Place of supply"]').innerText()) === 'Telangana (36)', 'place of supply');
    // Issued invoices cannot be edited.
    await p.goto(`${B}/invoices/${draftId}/edit`); await p.waitForURL(`**/invoices/${draftId}`);
    ok((await p.getByRole('link', { name: 'Edit draft' }).count()) === 0, 'edit offered on issued invoice');
    console.log('issue + numbering + lock OK');

    // 3. Inter-state invoice (Karnataka GSTIN) → IGST; second number.
    await p.goto(`${B}/invoices/new`);
    await p.getByRole('button', { name: 'New customer' }).click();
    await p.fill('#cust-name', 'Kaveri Garments Pvt Ltd');
    await p.fill('#cust-gstin', KA);
    ok((await p.locator('#cust-stateCode').inputValue()) === '29', 'customer state not from GSTIN');
    ok((await p.locator('#placeOfSupply').inputValue()) === '29', 'place of supply not Karnataka');
    await p.fill('#cust-email', 'buyer@kaveri.example.in');
    await p.fill('#it0-desc', 'Printed silk saree'); await p.fill('#it0-hsn', '50072010'); await p.fill('#it0-qty', '4'); await p.fill('#it0-rate', '2,499.50');
    await p.locator('[data-item="0"] select[aria-label="Discount type"]').selectOption('amt'); await p.fill('#it0-disc', '998');
    await p.selectOption('#it0-gst', '1200');
    // gross 999800, disc 99800, taxable 900000, igst 108000 → 1008000.
    await p.waitForFunction(() => document.querySelector('[data-editor-total]')?.getAttribute('data-editor-total') === '1008000');
    ok(await p.getByText('Inter-state supply · IGST').isVisible(), 'inter-state label');
    await p.getByRole('button', { name: 'Save and issue' }).click();
    await p.locator('[role=dialog]').getByRole('button', { name: /^Issue for/ }).click();
    await p.waitForURL('**?issued=1');
    const id2 = p.url().split('/invoices/')[1].split('?')[0];
    const i2 = await db.invoice.findUnique({ where: { id: id2 } });
    ok(i2.number === `PR/${fy}/0002` && i2.igst === 108000 && i2.cgst === 0 && i2.total === 1008000, `inter-state ${JSON.stringify(i2)}`);
    ok((await p.locator('[data-total-row="IGST"]').count()) === 1 && (await p.locator('[data-total-row="CGST"]').count()) === 0, 'inter-state sheet should show IGST only');
    ok((await p.locator('[data-words]').innerText()) === 'Rupees Ten Thousand Eighty Only', 'words 2');
    await p.screenshot({ path: `${out}/invoice-view.png`, fullPage: true });
    console.log('IGST invoice OK');

    // PDF of the issued invoice: valid, named by number, 1 page.
    const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('link', { name: 'Download PDF' }).click()]);
    ok(dl.suggestedFilename() === `PR-${fy}-0002.pdf`, `pdf name ${dl.suggestedFilename()}`);
    const pdfBytes = fs.readFileSync(await dl.path());
    ok(pdfBytes.subarray(0, 5).toString() === '%PDF-' && pdfBytes.length > 10000, 'pdf invalid');
    const { PDFDocument } = require('pdf-lib');
    const pdf = await PDFDocument.load(pdfBytes);
    ok(pdf.getPageCount() === 1 && pdf.getTitle().includes(`PR/${fy}/0002`), 'pdf pages/title');
    fs.writeFileSync(`${out}/invoice.pdf`, pdfBytes);
    console.log('PDF OK');

    // Print: only the sheet; window.print is called.
    await p.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed++; }; });
    await p.getByRole('button', { name: 'Print' }).click();
    ok((await p.evaluate(() => window.__printed)) === 1, 'print not called');
    await p.evaluate(() => document.documentElement.classList.add('inv-printing'));
    await p.emulateMedia({ media: 'print' });
    ok(await p.evaluate(() => getComputedStyle(document.querySelector('header, nav')).visibility === 'hidden' && getComputedStyle(document.querySelector('[data-invoice-sheet]')).visibility === 'visible'), 'print hides chrome');
    await p.emulateMedia({ media: 'screen' }); await p.evaluate(() => document.documentElement.classList.remove('inv-printing'));
    console.log('print OK');

    // 4. Email to customer with PDF attached.
    await p.getByRole('button', { name: 'Email to customer' }).click();
    ok((await p.locator('#em-to').inputValue()) === 'buyer@kaveri.example.in', 'customer email not prefilled');
    await p.fill('#em-msg', 'Thank you for your order.');
    await p.locator('[role=dialog]').getByRole('button', { name: 'Send invoice' }).click();
    await p.getByText('Invoice emailed to buyer@kaveri.example.in').waitFor();
    const mail = await waitMail((x) => x.template === 'invoiceToCustomer' && x.to === 'buyer@kaveri.example.in', 'invoice email');
    ok(mail.subject === `Invoice PR/${fy}/0002 from Priya Rao Textiles`, `subject ${mail.subject}`);
    ok(mail.attachments?.[0]?.filename === `PR-${fy}-0002.pdf` && mail.attachments[0].head === '%PDF-', 'attachment missing');
    ok(mail.replyTo === 'billing@priyatextiles.example.in' && mail.fromName === 'Priya Rao Textiles', 'reply-to / from name');
    ok(mail.html.includes('Thank you for your order.') && mail.html.includes('₹10,080.00') && !mail.html.includes('Communication preferences'), 'email body');
    ok(!mail.html.includes('9876500013'), 'member mobile leaked');
    ok((await db.invoice.findUnique({ where: { id: id2 } })).emailCount === 1, 'emailCount');
    await p.getByText(/Emailed 1 time/).waitFor();
    // Draft cannot be emailed (server check).
    console.log('email OK');

    // 5. Paid / unpaid.
    await p.getByRole('button', { name: 'Mark as paid' }).click();
    await p.fill('#paid-note', 'UPI 412345678901');
    await p.locator('[role=dialog]').getByRole('button', { name: 'Mark as paid' }).click();
    await p.getByText('Marked as paid').waitFor();
    ok((await db.invoice.findUnique({ where: { id: id2 } })).paidAt, 'not paid');
    await p.locator('[data-paid-line]').getByText(/Paid on/).waitFor();
    await p.getByRole('button', { name: 'Mark as unpaid' }).click();
    await p.locator('[role=dialog]').getByRole('button', { name: 'Mark as unpaid' }).click();
    await p.getByText('Marked as unpaid').waitFor();
    ok(!(await db.invoice.findUnique({ where: { id: id2 } })).paidAt, 'still paid');
    await p.getByRole('button', { name: 'Mark as paid' }).click();
    await p.locator('[role=dialog]').getByRole('button', { name: 'Mark as paid' }).click();
    await p.locator('[data-paid-line]').getByText(/Paid on/).waitFor();
    ok((await db.invoice.findUnique({ where: { id: id2 } })).paidAt, 'not paid again');
    console.log('paid/unpaid OK');

    // 6. History: overdue (move invoice 1 due date into the past), filters, search, summary.
    await db.invoice.update({ where: { id: draftId }, data: { dueDate: new Date(Date.now() - 3 * 864e5), invoiceDate: new Date(Date.now() - 20 * 864e5) } });
    await p.goto(`${B}/invoices`);
    ok((await p.locator(`[data-invoice-row="PR/${fy}/0001"]`).getAttribute('data-status')) === 'overdue', 'overdue status');
    ok((await p.locator(`[data-invoice-row="PR/${fy}/0002"]`).getAttribute('data-status')) === 'paid', 'paid status');
    ok((await p.locator('[data-summary="outstanding"]').innerText()).includes(money(200800)), 'outstanding');
    ok((await p.locator('[data-summary="overdue"]').innerText()).includes('1'), 'overdue count');
    await p.getByRole('link', { name: 'Paid', exact: true }).click(); await p.waitForURL('**status=paid');
    ok((await p.locator('[data-invoice-row]').count()) === 1, 'paid filter');
    await p.getByRole('link', { name: 'Overdue', exact: true }).click(); await p.waitForURL('**status=overdue');
    ok((await p.locator(`[data-invoice-row="PR/${fy}/0001"]`).count()) === 1 && (await p.locator('[data-invoice-row]').count()) === 1, 'overdue filter');
    await p.getByRole('link', { name: 'All', exact: true }).click(); await p.waitForURL((u) => !u.search.includes('status'));
    await p.fill('input[name=q]', 'Kaveri'); await p.keyboard.press('Enter'); await p.waitForURL('**q=Kaveri**');
    ok((await p.locator('[data-invoice-row]').count()) === 1 && (await p.locator(`[data-invoice-row="PR/${fy}/0002"]`).count()) === 1, 'search by customer');
    await p.fill('input[name=q]', 'shirting'); await p.keyboard.press('Enter'); await p.waitForURL('**q=shirting**');
    ok((await p.locator(`[data-invoice-row="PR/${fy}/0001"]`).count()) === 1 && (await p.locator('[data-invoice-row]').count()) === 1, 'search by item');
    await p.fill('input[name=q]', `0002`); await p.keyboard.press('Enter'); await p.waitForURL('**q=0002**');
    ok((await p.locator('[data-invoice-row]').count()) === 1, 'search by number');
    await p.screenshot({ path: `${out}/invoices-list.png` });
    console.log('history, filters, search OK');

    // 7. Draft delete.
    await p.goto(`${B}/invoices/new`);
    await p.locator('#customerPick').selectOption({ label: 'Anand Traders' });
    await p.fill('#it0-desc', 'Sample'); await p.fill('#it0-rate', '10');
    await p.getByRole('button', { name: 'Save draft' }).click(); await p.waitForURL('**/edit?saved=1');
    const id3 = p.url().split('/invoices/')[1].split('/')[0];
    await p.goto(`${B}/invoices/${id3}`);
    await p.getByRole('button', { name: 'Delete draft' }).click();
    await p.locator('[role=alertdialog]').getByRole('button', { name: 'Delete draft' }).click();
    await p.waitForURL('**/invoices?deleted=1');
    ok(!(await db.invoice.findUnique({ where: { id: id3 } })), 'draft not deleted');
    // Next issued number is still 0003 (a deleted draft never had a number).
    console.log('draft delete OK');

    // 8. Customers page: both saved, edit one.
    await p.getByRole('link', { name: 'Customers' }).click(); await p.waitForURL('**/invoices/customers');
    await p.locator('[data-customer="Kaveri Garments Pvt Ltd"]').waitFor();
    await p.locator('[data-customer="Anand Traders"]').getByRole('button', { name: 'Edit' }).click();
    await p.fill('#cd-phone', '9000000001');
    await p.locator('[role=dialog]').getByRole('button', { name: 'Save customer' }).click();
    await p.getByText('Customer saved').waitFor();
    ok((await db.invoiceCustomer.findFirst({ where: { memberId: me.id, name: 'Anand Traders' } })).phone === '9000000001', 'customer edit');
    // Issued invoice keeps its snapshot.
    ok(!JSON.parse((await db.invoice.findUnique({ where: { id: draftId } })).buyer).phone, 'issued snapshot changed');
    console.log('customers OK');

    // 8b. Credit notes and cancellation.
    const cnn = (n) => `CN/${fy}/${String(n).padStart(4, '0')}`;
    // A paid invoice cannot be cancelled.
    await p.goto(`${B}/invoices/${id2}`);
    await p.getByRole('button', { name: 'Cancel invoice' }).click();
    await p.fill('#cancel-why', 'Raised by mistake');
    await p.locator('[role=alertdialog]').getByRole('button', { name: 'Cancel invoice' }).click();
    await p.getByText('This invoice is marked paid.').waitFor();
    await p.keyboard.press('Escape');
    // Credit note on invoice 1: 1 of 3 returned on line 1 + ₹100 value on line 2.
    await p.goto(`${B}/invoices/${draftId}`);
    await p.getByRole('link', { name: 'Issue credit note' }).click(); await p.waitForURL('**/credit-note');
    await p.getByRole('checkbox', { name: /Credit line 1/ }).check();
    await p.fill('#cn0-qty', '1');
    await p.getByRole('checkbox', { name: /Credit line 2/ }).check();
    await p.selectOption('#cn1-mode', 'value'); await p.fill('#cn1-value', '100');
    // line1 taxable 45000 + CGST/SGST 1125 each = 47250; line2 10000 + 900 + 900 = 11800; 59050 → 59100.
    await p.waitForFunction(() => document.querySelector('[data-cn-total]')?.getAttribute('data-cn-total') === '59100');
    await p.getByRole('button', { name: 'Issue credit note' }).click();
    await p.locator('[role=dialog]').getByRole('button', { name: 'Issue credit note' }).click();
    await p.waitForURL('**?issued=1');
    const cn1 = p.url().split('/invoices/')[1].split('?')[0];
    const c1 = await db.invoice.findUnique({ where: { id: cn1 }, include: { items: true } });
    ok(c1.kind === 'credit' && c1.number === cnn(1) && c1.originalId === draftId && c1.total === 59100 && c1.cgst === 2025 && c1.items.find((i) => i.originLine === 0).creditQtyMilli === 1000, `credit note wrong ${JSON.stringify({ n: c1.number, t: c1.total, c: c1.cgst })}`);
    await p.getByText('CREDIT NOTE', { exact: true }).waitFor();
    ok((await p.locator('[data-fact="Against invoice"]').innerText()) === `PR/${fy}/0001`, 'against invoice');
    ok((await p.locator('[data-words]').innerText()) === 'Rupees Five Hundred Ninety One Only', 'credit words');
    const [cdl] = await Promise.all([p.waitForEvent('download'), p.getByRole('link', { name: 'Download PDF' }).click()]);
    const cpdf = fs.readFileSync(await cdl.path());
    ok(cdl.suggestedFilename() === `CN-${fy}-0001.pdf` && cpdf.subarray(0, 5).toString() === '%PDF-', 'credit pdf');
    fs.writeFileSync(`${out}/credit-note.pdf`, cpdf);
    // Email the credit note.
    await p.getByRole('button', { name: 'Email to customer' }).click();
    await p.locator('[role=dialog]').getByRole('button', { name: 'Send credit note' }).click();
    await p.getByText('Credit note emailed to accounts@anand.example.in').waitFor();
    const cmail = await waitMail((x) => x.template === 'invoiceToCustomer' && x.subject.startsWith('Credit note'), 'credit note email');
    ok(cmail.subject === `Credit note ${cnn(1)} from Priya Rao Textiles` && cmail.html.includes(`PR/${fy}/0001`) && cmail.attachments[0].filename === `CN-${fy}-0001.pdf`, 'credit email content');
    // Invoice 1 now shows the credit and the balance; list outstanding drops.
    await p.goto(`${B}/invoices/${draftId}`);
    await p.locator(`[data-credit-row="${cnn(1)}"]`).waitFor();
    ok((await p.locator('[data-balance]').getAttribute('data-balance')) === String(200800 - 59100), 'balance after credit');
    await p.goto(`${B}/invoices`);
    ok((await p.locator('[data-summary="outstanding"]').innerText()).includes(money(200800 - 59100)), 'outstanding after credit');
    await p.getByRole('link', { name: 'Credit notes', exact: true }).click(); await p.waitForURL('**status=credit');
    ok((await p.locator(`[data-invoice-row="${cnn(1)}"]`).getAttribute('data-status')) === 'credit' && (await p.locator('[data-invoice-row]').count()) === 1, 'credit filter');
    console.log('credit note OK');

    // Over-crediting is refused; caps reflect what is left.
    await p.goto(`${B}/invoices/${draftId}/credit-note`);
    await p.getByRole('checkbox', { name: /Credit line 1/ }).check();
    await p.fill('#cn0-qty', '3');
    await p.getByRole('button', { name: 'Issue credit note' }).click();
    await p.locator('[role=dialog]').getByRole('button', { name: 'Issue credit note' }).click();
    await p.getByText('At most 2 can still be returned.').waitFor();
    // An invoice with credit notes cannot be cancelled.
    await p.goto(`${B}/invoices/${draftId}`);
    await p.getByRole('button', { name: 'Cancel invoice' }).click();
    await p.fill('#cancel-why', 'Order withdrawn');
    await p.locator('[role=alertdialog]').getByRole('button', { name: 'Cancel invoice' }).click();
    await p.getByText('This invoice has credit notes.').waitFor();
    await p.keyboard.press('Escape');
    // Cancel the credit note: the balance returns, the number is not reused.
    await p.goto(`${B}/invoices/${cn1}`);
    await p.getByRole('button', { name: 'Cancel credit note' }).click();
    await p.fill('#cancel-why', 'Goods not returned after all');
    await p.locator('[role=alertdialog]').getByRole('button', { name: 'Cancel credit note' }).click();
    await p.getByText('Credit note cancelled').waitFor();
    ok((await db.invoice.findUnique({ where: { id: cn1 } })).cancelReason === 'Goods not returned after all', 'credit not cancelled');
    await p.getByRole('button', { name: 'Email to customer' }).waitFor({ state: 'detached', timeout: 10000 }).catch(() => {});
    ok((await p.getByRole('button', { name: 'Email to customer' }).count()) === 0, 'email offered for cancelled');
    await p.locator('[data-cancelled]').waitFor();
    await p.goto(`${B}/invoices/${draftId}`);
    ok((await p.locator('[data-balance]').count()) === 0, 'cancelled credit still reduces balance');
    await p.getByRole('link', { name: 'Issue credit note' }).click(); await p.waitForURL('**/credit-note');
    await p.getByRole('checkbox', { name: /Credit line 2/ }).check();
    await p.selectOption('#cn1-mode', 'value'); await p.fill('#cn1-value', '50');
    await p.selectOption('#cn-reason', 'discount');
    await p.getByRole('button', { name: 'Issue credit note' }).click();
    await p.locator('[role=dialog]').getByRole('button', { name: 'Issue credit note' }).click();
    await p.waitForURL('**?issued=1');
    ok((await db.invoice.findUnique({ where: { id: p.url().split('/invoices/')[1].split('?')[0] } })).number === cnn(2), 'credit number reused');
    console.log('credit caps, cancel credit, numbering OK');

    // Cancel an unpaid invoice with no credit notes.
    await p.goto(`${B}/invoices/new`);
    await p.locator('#customerPick').selectOption({ label: 'Anand Traders' });
    await p.fill('#it0-desc', 'Sample bale'); await p.fill('#it0-hsn', '5208'); await p.fill('#it0-rate', '1000');
    await p.getByRole('button', { name: 'Save and issue' }).click();
    await p.locator('[role=dialog]').getByRole('button', { name: /^Issue for/ }).click();
    await p.waitForURL('**?issued=1');
    const id4 = p.url().split('/invoices/')[1].split('?')[0];
    ok((await db.invoice.findUnique({ where: { id: id4 } })).number === `PR/${fy}/0003`, 'third invoice number');
    await p.getByRole('button', { name: 'Cancel invoice' }).click();
    await p.fill('#cancel-why', 'x');
    await p.locator('[role=alertdialog]').getByRole('button', { name: 'Cancel invoice' }).click();
    await p.getByText('Give the reason for cancelling').waitFor();
    await p.fill('#cancel-why', 'Order cancelled before delivery');
    await p.locator('[role=alertdialog]').getByRole('button', { name: 'Cancel invoice' }).click();
    await p.getByText('Invoice cancelled').waitFor();
    await p.locator('[data-cancelled]').waitFor();
    ok((await p.getByRole('button', { name: 'Mark as paid' }).count()) === 0 && (await p.getByRole('link', { name: 'Issue credit note' }).count()) === 0, 'actions on cancelled invoice');
    const [xdl] = await Promise.all([p.waitForEvent('download'), p.getByRole('link', { name: 'Download PDF' }).click()]);
    fs.writeFileSync(`${out}/cancelled-invoice.pdf`, fs.readFileSync(await xdl.path()));
    await p.goto(`${B}/invoices/${id4}/credit-note`);
    await p.getByText('This invoice is cancelled.').waitFor();
    await p.goto(`${B}/invoices?status=cancelled`);
    ok((await p.locator(`[data-invoice-row="PR/${fy}/0003"]`).getAttribute('data-status')) === 'cancelled', 'cancelled filter');
    await p.goto(`${B}/invoices?status=unpaid`);
    ok((await p.locator(`[data-invoice-row="PR/${fy}/0003"]`).count()) === 0, 'cancelled invoice counted as unpaid');
    ok((await db.invoiceCounter.findUnique({ where: { memberId_fy: { memberId: me.id, fy: `20${fy.slice(0, 2)}-${fy.slice(3)}` } } })).next === 4, 'number freed after cancel');
    console.log('invoice cancellation OK');

    // 9. Access: another member cannot see these; a member who is not active sees the locked page.
    // The other member is set to SUBMITTED for the locked-page check (membership is now auto-approved, so test
    // members are usually active), then ACTIVE for the access checks, and restored afterwards.
    const prevStatus = other.status;
    await db.member.update({ where: { id: other.id }, data: { status: 'SUBMITTED' } });
    try {
      const o = await signIn(b, '9876500011');
      await o.p.goto(`${B}/invoices`);
      await o.p.getByText('Invoicing opens when your membership is active').waitFor();
      await db.member.update({ where: { id: other.id }, data: { status: 'ACTIVE' } });
      const r = await o.p.goto(`${B}/invoices/${id2}`);
      ok(r.status() === 404, `other member saw invoice: ${r.status()}`);
      ok((await o.ctx.request.get(`${B}/invoices/${id2}/pdf`)).status() === 404, 'other member got pdf');
      await o.p.goto(`${B}/invoices`);
      ok((await o.p.locator('[data-invoice-row]').count()) === 0, 'other member sees invoices');
    } finally { await db.member.update({ where: { id: other.id }, data: { status: prevStatus } }); }
    console.log('access control OK');

    // 10. Audit.
    for (const a of ['invoice.profile', 'invoice.issue', 'invoice.email', 'invoice.paid', 'invoice.unpaid', 'invoice.delete_draft', 'invoice.credit_note', 'invoice.credit_cancel', 'invoice.cancel']) {
      ok(await db.auditLog.findFirst({ where: { actorId: me.id, action: a, at: { gte: since } } }), `not audited: ${a}`);
    }
    console.log('audit OK');

    // 11. Phone layout.
    const ph = await (await b.newContext({ viewport: { width: 390, height: 844 }, storageState: await ctx.storageState() })).newPage();
    ph.on('pageerror', (e) => errs.push(e.message));
    for (const path of ['/invoices', `/invoices/${id2}`, '/invoices/new', '/invoices/settings', '/invoices/customers', `/invoices/${draftId}/credit-note`, `/invoices/${cn1}`]) {
      await ph.goto(`${B}${path}`); await ph.waitForLoadState('networkidle');
      ok(await ph.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `horizontal scroll on phone: ${path}`);
    }
    await ph.goto(`${B}/invoices/${id2}`); await ph.screenshot({ path: `${out}/invoice-mobile.png`, fullPage: true });
    await ph.goto(`${B}/invoices/new`); await ph.screenshot({ path: `${out}/invoice-editor-mobile.png`, fullPage: true });
    ok(errs.length === 0, `page errors: ${errs.join(' | ')}`);
    console.log('mobile OK');
    console.log('INVOICES PASS');
  } catch (e) {
    console.log('FAIL', e.message);
    process.exitCode = 1;
  } finally {
    await b.close();
    await db.$disconnect();
  }
})();
