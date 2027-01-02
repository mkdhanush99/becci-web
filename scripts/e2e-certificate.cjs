// Membership certificate lifecycle end to end (local test data only: quick-login members pm1/pm2, mock Cashfree).
// Covers the 13 required cases: no certificate on registration, pending, failed or unconfirmed payment; issue on an
// admin-confirmed payment; fee-waiver policy; repeated webhooks; email failure keeps the certificate; resend; valid,
// revoked and invalid QR verification; private data never exposed. Plus reissue, settings permissions and screenshots.
// Phases (the email-failure phase needs the server started with a failing email provider):
//   node scripts/e2e-certificate.cjs <outdir> main    — server: start-full.sh (EMAIL_TRANSPORT=capture)
//   node scripts/e2e-certificate.cjs <outdir> fail    — server: EXTRA="EMAIL_TRANSPORT=live RESEND_API_KEY=re_test RESEND_BASE_URL=http://127.0.0.1:4596"
//   node scripts/e2e-certificate.cjs <outdir> after   — server: start-full.sh again (resend after the failure, cleanup)
// QR decoding uses jsqr + pngjs from QR_TOOLS (a folder with node_modules), not project dependencies.
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const { createHash, createHmac } = require("node:crypto");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const B = "http://localhost:3000", MOCK = "http://127.0.0.1:4597", MAIL = process.env.EMAIL_CAPTURE_DIR || "/tmp/becci-mail";
const ok = (c, m) => { if (!c) throw new Error(m); };
const quickMobile = (u) => "9" + String(parseInt(createHash("sha256").update(`quick:${u.toLowerCase()}`).digest("hex").slice(0, 12), 16) % 900000000).padStart(9, "0");
const SDK_STUB = `window.Cashfree=function(){return{checkout:function(o){if(window.__cfHold){return Promise.resolve({error:{message:"closed"}})}location.href="${MOCK}/pay?session="+encodeURIComponent(o.paymentSessionId);return new Promise(function(){})}}};`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const EMAIL = { pm1: "cert-test-pm1@example.in", pm2: "cert-test-pm2@example.in" };
const results = [];
const pass = (n, what) => { results.push(`PASS ${String(n).padStart(2)}  ${what}`); console.log(`PASS ${n}: ${what}`); };

(async () => {
  if (process.env.APP_ENV === "production") throw new Error("refusing to run against production");
  const out = process.argv[2] || "/tmp/e2e-certificate"; const phase = process.argv[3] || "main";
  fs.mkdirSync(out, { recursive: true });
  const db = new PrismaClient(); const b = await chromium.launch(); const errors = [];
  const tools = process.env.QR_TOOLS ? path.join(process.env.QR_TOOLS, "node_modules") : null;
  const pdfText = (buf) => { const f = `${out}/tmp.pdf`; fs.writeFileSync(f, buf); return execFileSync("pdftotext", ["-layout", f, "-"]).toString(); };
  const qrOf = (buf) => {
    const jsQR = require(path.join(tools, "jsqr")), { PNG } = require(path.join(tools, "pngjs"));
    const f = `${out}/qr.pdf`; fs.writeFileSync(f, buf); execFileSync("pdftoppm", ["-r", "200", "-png", "-singlefile", f, `${out}/qr`]);
    const png = PNG.sync.read(fs.readFileSync(`${out}/qr.png`)); return jsQR(new Uint8ClampedArray(png.data), png.width, png.height)?.data ?? null;
  };
  const mails = (certNo) => fs.existsSync(MAIL) ? fs.readdirSync(MAIL).filter((f) => f.endsWith("-certificate.json")).map((f) => JSON.parse(fs.readFileSync(`${MAIL}/${f}`, "utf8"))).filter((m) => m.text.includes(certNo)) : [];
  const until = async (fn, what, ms = 15000) => { const t = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t > ms) throw new Error(`timed out: ${what}`); await sleep(250); } };
  const quick = async (user, pass_, vp = { width: 1440, height: 960 }) => {
    const ctx = await b.newContext({ viewport: vp }); const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(`${user}: ${e.message}`));
    await ctx.route("https://sdk.cashfree.com/js/v3/cashfree.js", (r) => r.fulfill({ status: 200, contentType: "application/javascript", body: SDK_STUB }));
    await p.goto(`${B}/quick`); await p.fill("#username", user); await p.fill("#password", pass_);
    await p.getByRole("button", { name: "Sign in" }).click(); await p.waitForURL(/\/(admin|dashboard)$/); return p;
  };
  const member = (u) => db.member.findUnique({ where: { mobile: quickMobile(u) } });
  const reset = async (u, status) => {
    const m = await member(u);
    await db.membershipCertificate.deleteMany({ where: { memberId: m.id } }); await db.membershipOrder.deleteMany({ where: { memberId: m.id } }); await db.payment.deleteMany({ where: { memberId: m.id } });
    await db.feeWaiver.deleteMany({ where: { memberId: m.id } }); await db.membershipCertificate.deleteMany({ where: { memberId: m.id } });
    return db.member.update({ where: { id: m.id }, data: { status, email: EMAIL[u], categoryId: null, memberNo: null, memberSince: null, validFrom: null, validUntil: null, certificateAt: null, submittedAt: status === "TEMPORARY" ? null : new Date() } });
  };
  const hook = async (orderId, type, status, amount) => {
    const body = JSON.stringify({ type, event_time: new Date().toISOString(), data: { order: { order_id: orderId, order_amount: amount }, payment: { payment_status: status } } });
    const ts = String(Math.floor(Date.now() / 1000)); const sig = createHmac("sha256", "cf_test_secret").update(ts + body).digest("base64");
    return (await fetch(`${B}/api/payments/cashfree`, { method: "POST", headers: { "content-type": "application/json", "x-webhook-timestamp": ts, "x-webhook-signature": sig }, body })).status;
  };
  const certs = async (u) => db.membershipCertificate.findMany({ where: { memberId: (await member(u)).id }, orderBy: { createdAt: "asc" } });
  const record = (p, id) => p.goto(`${B}/admin/members/${id}?tab=membership`).then(() => p.locator("[data-cert-panel]").waitFor());
  const confirmDialog = async (p, label, confirm, fill) => {
    const panel = p.locator("[data-cert-panel]");
    await p.waitForLoadState("networkidle"); await panel.getByRole("button", { name: label, exact: true }).click();
    const dlg = p.locator("dialog[open]"); await dlg.waitFor();
    if (fill) await dlg.locator("textarea[name=reason]").fill(fill);
    await dlg.getByRole("button", { name: confirm }).click();
  };
  const verifyPath = (c) => `/verify/certificate/${c.token}`;
  const affiliate = await db.category.findUnique({ where: { name: "Affiliate Membership" } });
  ok(affiliate && affiliate.fee === 999, "Affiliate plan missing");

  try {
    if (phase === "main") {
      const saved = {}; for (const u of ["pm1", "pm2"]) saved[u] = (await member(u)).email;
      fs.writeFileSync(`${out}/emails.json`, JSON.stringify(saved));
      await db.category.updateMany({ data: { payUrl: "" } }); await db.feeWaiverPolicy.deleteMany({});
      await db.certificateConfig.upsert({ where: { id: 1 }, update: { autoIssueOnline: false, issueOnWaiver: true, autoEmail: true, signatoryName: "", signatoryTitle: "" }, create: { id: 1 } });
      const admin = await quick("gsup", "gpass8");

      // 1 — registration without payment
      const p1 = await quick("pm1", "ppass1"), p2 = await quick("pm2", "ppass2"); // quick sign-in creates/activates the test member: reset after
      let m1 = await reset("pm1", "TEMPORARY");
      await p1.goto(`${B}/certificate`); await p1.locator('[data-cert-state="none"]').waitFor();
      ok((await p1.request.get(`${B}/api/membership/certificate`)).status() === 404, "registered member got a certificate PDF");
      await record(admin, m1.id);
      ok(await admin.locator("[data-cert-panel]").getByRole("button", { name: "Generate certificate" }).count() === 0, "Generate offered for a registration");
      { const r = await admin.locator("[data-cert-reason]").innerText(); ok(/not active/i.test(r), `registration reason missing: ${r}`); }
      ok((await certs("pm1")).length === 0, "certificate on registration");
      pass(1, "Registration without payment issues no certificate (member page, PDF route 404, no Generate action)");

      // 2 — pending payment (checkout started, not paid)
      m1 = await reset("pm1", "APPROVED");
      await p1.goto(`${B}/upgrade`); await p1.locator(`[data-pay-plan="${affiliate.id}"]`).waitFor();
      await p1.waitForLoadState("networkidle"); await p1.evaluate(() => { window.__cfHold = true; });
      await p1.locator(`[data-pay-plan="${affiliate.id}"]`).click(); await p1.getByText("The payment was not completed").waitFor();
      const order = await db.membershipOrder.findFirst({ where: { memberId: m1.id }, orderBy: { createdAt: "desc" } });
      ok(order && order.status === "CREATED", "order not created");
      await p1.goto(`${B}/upgrade/return?order_id=${order.orderId}`); await p1.locator('[data-payment-result="pending"]').waitFor();
      ok((await certs("pm1")).length === 0 && (await member("pm1")).status === "APPROVED", "pending payment issued a certificate");
      pass(2, "Pending payment (order created, unpaid) issues no certificate");

      // 3 — failed payment (signed failure webhook; the server re-checks Cashfree and finds it unpaid)
      const fs3 = await hook(order.orderId, "PAYMENT_FAILED_WEBHOOK", "FAILED", 999);
      ok(fs3 === 200, `failure webhook status ${fs3}`);
      ok((await certs("pm1")).length === 0 && (await member("pm1")).status === "APPROVED", "failed payment issued a certificate");
      pass(3, "Failed payment issues no certificate and does not activate");

      // 4 — successful online payment, not yet confirmed by an admin
      await fetch(`${MOCK}/__paid/${encodeURIComponent(order.orderId)}`, { method: "POST" });
      ok(await hook(order.orderId, "PAYMENT_SUCCESS_WEBHOOK", "SUCCESS", 999) === 200, "success webhook rejected");
      m1 = await member("pm1");
      const pay = await db.payment.findFirst({ where: { memberId: m1.id } });
      ok(m1.status === "ACTIVE" && pay && pay.recordedBy === "cashfree" && !pay.confirmedAt, "online payment not recorded as unconfirmed");
      ok((await certs("pm1")).length === 0, "unconfirmed payment issued a certificate");
      await p1.goto(`${B}/certificate`); await p1.getByText("Your payment is being confirmed").waitFor();
      await record(admin, m1.id);
      ok(/awaiting confirmation/.test(await admin.locator('[data-cert-status="payment"]').innerText()), "panel does not show awaiting confirmation");
      ok(await admin.locator("[data-cert-panel]").getByRole("button", { name: "Generate certificate" }).count() === 0, "Generate offered before confirmation");
      pass(4, "Successful but unconfirmed payment issues no certificate (shown as awaiting confirmation)");

      // 7a — repeated webhooks before confirmation create nothing
      for (let i = 0; i < 3; i++) ok(await hook(order.orderId, "PAYMENT_SUCCESS_WEBHOOK", "SUCCESS", 999) === 200, "repeat webhook rejected");
      ok((await certs("pm1")).length === 0 && (await db.payment.count({ where: { memberId: m1.id } })) === 1, "repeated webhooks created records");

      // 5 — admin confirms the payment: certificate issued and emailed
      await admin.waitForTimeout(400); await admin.screenshot({ path: `${out}/admin-record-awaiting.png`, fullPage: true });
      await confirmDialog(admin, "Confirm payment", "Confirm payment");
      await admin.getByText("Payment confirmed and the certificate issued").waitFor();
      let list = await certs("pm1");
      ok(list.length === 1, `expected 1 certificate, got ${list.length}`);
      let c1 = list[0];
      ok(c1.status === "ISSUED" && c1.basis === "payment" && c1.paymentId === pay.id && c1.current === m1.id, "certificate record wrong");
      ok(/^BECCI-CERT-\d{4}-\d{6}$/.test(c1.certNo) && /^[A-Za-z0-9_-]{32}$/.test(c1.token), "certificate number or token format wrong");
      ok((await db.payment.findUnique({ where: { id: pay.id } })).confirmedBy, "confirmation not recorded");
      ok(await db.auditLog.findFirst({ where: { action: "membership:payment_confirm", target: m1.id } }) && await db.auditLog.findFirst({ where: { action: "certificate:issue", target: m1.id } }), "confirm/issue not audited");
      c1 = await until(async () => { const c = await db.membershipCertificate.findUnique({ where: { id: c1.id } }); return c.deliveryStatus === "sent" ? c : null; }, "certificate email");
      const sent = mails(c1.certNo);
      ok(sent.length === 1, `expected 1 certificate email, got ${sent.length}`);
      ok(sent[0].to === EMAIL.pm1 && sent[0].subject === "Your Official BECCI Membership Certificate", "email subject/recipient wrong");
      ok(sent[0].attachments?.length === 1 && sent[0].attachments[0].head === "%PDF-" && sent[0].attachments[0].filename === `BECCI-Membership-Certificate-${c1.certNo}.pdf`, "PDF not attached");
      ok(sent[0].text.includes(`Dear ${m1.name}`) && sent[0].text.includes(verifyPath(c1)) && /BECCI Membership Team/.test(sent[0].text), "email body wrong");
      fs.writeFileSync(`${out}/certificate-email.html`, sent[0].html);
      pass(5, `Admin-confirmed payment issues ${c1.certNo} and emails it with the PDF attached`);

      // 7b — repeated webhooks, return-page reloads and a second confirm after issue: still one certificate, one email
      for (let i = 0; i < 3; i++) await hook(order.orderId, "PAYMENT_SUCCESS_WEBHOOK", "SUCCESS", 999);
      await p1.goto(`${B}/upgrade/return?order_id=${order.orderId}`); await p1.reload();
      await sleep(1500);
      ok((await certs("pm1")).length === 1 && mails(c1.certNo).length === 1 && (await db.payment.count({ where: { memberId: m1.id } })) === 1, "repeat events duplicated the certificate or email");
      pass(7, "Repeated webhooks (×6) and return-page reloads leave one certificate and one email (concurrent issue checked after revocation)");

      // 9 — resend
      await record(admin, m1.id);
      await confirmDialog(admin, "Resend email", "Send email");
      await admin.getByText("Certificate emailed again.").waitFor();
      c1 = await db.membershipCertificate.findUnique({ where: { id: c1.id } });
      ok(c1.sendCount === 2 && c1.deliveryStatus === "sent" && mails(c1.certNo).length === 2, "resend did not send a second email");
      ok(await db.auditLog.findFirst({ where: { action: "certificate:resend", target: m1.id } }), "resend not audited");
      await admin.waitForTimeout(400); await admin.screenshot({ path: `${out}/admin-record-issued.png`, fullPage: true });
      pass(9, "Admin resend emails the certificate again (send count 2, audited)");

      // 10 — the QR code on the PDF opens a green VALID verification page
      const pdf = await p1.request.get(`${B}/api/membership/certificate`);
      ok(pdf.status() === 200 && pdf.headers()["content-type"] === "application/pdf", "member PDF download");
      const pbuf = await pdf.body(); fs.writeFileSync(`${out}/certificate-issued-test-data.pdf`, pbuf);
      const text = pdfText(pbuf).replace(/\s+/g, " ");
      ok(text.includes("CERTIFICATE OF MEMBERSHIP") && text.includes(m1.name) && text.includes(c1.certNo) && text.includes(c1.memberNo) && text.includes("This is to certify that"), "PDF text not searchable/complete");
      const fonts = execFileSync("pdffonts", [`${out}/tmp.pdf`]).toString().split("\n").slice(2).filter(Boolean);
      ok(fonts.length && fonts.every((r) => r.trim().split(/\s+/).slice(-5)[0] === "yes") && fonts.some((r) => /Cinzel/.test(r)) && fonts.some((r) => /Cormorant/.test(r)), "fonts not embedded");
      const qr = qrOf(pbuf); ok(qr && qr.endsWith(verifyPath(c1)), `QR decodes to ${qr}`);
      const vp = await b.newPage({ viewport: { width: 1440, height: 1000 } });
      await vp.goto(`${B}${new URL(qr).pathname}`);
      ok(await vp.locator('[data-cert-result="active"]').count() === 1, "valid certificate not shown as active");
      const vtext = await vp.locator("[data-cert-result]").innerText();
      ok(/valid certificate/i.test(vtext) && vtext.includes("This certificate is authentic and has been issued by BECCI.") && vtext.includes(c1.certNo) && vtext.includes(m1.name), "valid page text wrong");
      await vp.screenshot({ path: `${out}/verify-valid-desktop.png`, fullPage: true });
      pass(10, "QR on the PDF decodes to the verification link, which shows a green VALID CERTIFICATE result");

      // 13 — privacy
      const html = await vp.content();
      const leaked = [m1.email, m1.mobile, m1.id, pay.receiptNo, pay.id, order.orderId, m1.dob, m1.appRef, m1.tempNo].filter((x) => x && String(x).length > 3 && html.includes(String(x)));
      const shown = await vp.locator("[data-cert-result]").innerText();
      const words = ["₹", "payment", "receipt", "caste", "community", "disab", "date of birth", "mobile", "@"].filter((w) => shown.toLowerCase().includes(w));
      ok(!leaked.length && !words.length, `verification page exposes: ${[...leaked, ...words].join(", ")}`);
      ok(!c1.token.includes(c1.certNo) && !c1.token.includes(m1.id) && !(await db.membershipCertificate.findFirst({ where: { token: c1.certNo } })), "token derived from number/id");
      ok((await (await fetch(`${B}/api/certificates/${c1.id}/pdf`)).status) === 404, "anonymous certificate PDF by id");
      ok((await (await fetch(`${B}/api/membership/certificate?member=${m1.id}`)).status) === 404, "anonymous member certificate");
      ok((await p2.request.get(`${B}/api/certificates/${c1.id}/pdf`)).status() === 404 && (await p2.request.get(`${B}/api/membership/certificate?member=${m1.id}`)).status() === 404, "another member reached the certificate");
      ok((await fetch(`${B}/api/certificates/preview?member=${m1.id}`, { redirect: "manual" })).status !== 200, "anonymous specimen preview");
      ok((await fetch(`${B}/verify/certificate/${c1.id}`)).status === 200 && (await (await fetch(`${B}/verify/certificate/${c1.id}`)).text()).includes('data-cert-result="invalid"'), "database id works as a verification token");
      const mod = await quick("gmod", "gpass5"); await mod.goto(`${B}/admin/certificates`); ok(!mod.url().includes("/admin/certificates"), "moderator opened certificate admin");
      pass(13, "Verification page shows no contact, DOB, community, payment or internal ids; PDFs need owner/admin; ids are not tokens");

      // 12 — invalid QR / link
      for (const bad of ["AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA", c1.token.slice(0, -1) + (c1.token.endsWith("A") ? "B" : "A"), "short", "..%2F..%2Fetc%2Fpasswd"]) {
        await vp.goto(`${B}/verify/certificate/${bad}`);
        ok(await vp.locator('[data-cert-result="invalid"]').count() === 1 && !/valid certificate/i.test(await vp.locator("[data-cert-result]").innerText()), `invalid token shown as valid: ${bad}`);
      }
      await vp.screenshot({ path: `${out}/verify-invalid-desktop.png`, fullPage: true });
      pass(12, "Invalid, tampered and malformed links show NOT FOUND, never a valid status");

      // Member certificate page (desktop + mobile, landscape preview not distorted)
      await p1.goto(`${B}/certificate`); await p1.locator('[data-cert-state="active"]').waitFor(); await p1.waitForTimeout(800);
      const box = await p1.locator("figure").first().boundingBox(); ok(Math.abs(box.width / box.height - 841.89 / 595.28) < 0.02, "preview aspect distorted");
      await p1.screenshot({ path: `${out}/member-certificate-desktop.png`, fullPage: true });
      const mob = await (await b.newContext({ viewport: { width: 390, height: 844 }, storageState: await p1.context().storageState() })).newPage();
      await mob.goto(`${B}/certificate`); await mob.locator('[data-cert-state="active"]').waitFor(); await mob.waitForTimeout(800);
      const mbox = await mob.locator("figure").first().boundingBox(); ok(mbox.width >= 600 && Math.abs(mbox.width / mbox.height - 841.89 / 595.28) < 0.02, "mobile preview squeezed or distorted");
      ok(await mob.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "mobile page scrolls sideways");
      await mob.screenshot({ path: `${out}/member-certificate-mobile.png`, fullPage: true });
      await p1.goto(`${B}/profile`); await p1.getByRole("link", { name: "Membership certificate" }).waitFor();

      // 6 — approved fee waiver follows the policy (off: nothing; on: issued, recorded as waiver not payment)
      await admin.goto(`${B}/admin/certificates?q=settings`); await admin.locator("[data-cert-settings]").waitFor();
      await admin.locator('input[name=issueOnWaiver]').uncheck(); await admin.getByRole("button", { name: "Save settings" }).click();
      await admin.getByText(/Saved\. Changed: Issue on fee waiver/).waitFor();
      let m2 = await reset("pm2", "APPROVED");
      await admin.goto(`${B}/admin/members/${m2.id}?tab=membership`);
      const actForm = admin.locator("form", { has: admin.getByRole("heading", { name: "Activate membership" }) });
      await actForm.locator("select[name=categoryId]").selectOption(String(affiliate.id));
      await actForm.locator("input[name=waiver]").fill("Committee resolution (test data)");
      await actForm.getByRole("button", { name: "Activate membership" }).click();
      await admin.waitForURL(/done=activated/); await admin.locator("[data-cert-panel]").waitFor();
      { const st = (await member("pm2")).status, n = (await certs("pm2")).length, cfg = await db.certificateConfig.findUnique({ where: { id: 1 } });
        if (st !== "ACTIVE") await admin.screenshot({ path: `${out}/debug-waiver.png`, fullPage: true });
        ok(st === "ACTIVE" && n === 0, `waiver step: status ${st}, certificates ${n}, issueOnWaiver ${cfg.issueOnWaiver}`); }
      ok(/does not issue certificates on a waiver/.test(await admin.locator("[data-cert-reason]").innerText()), "policy-off reason missing");
      await admin.goto(`${B}/admin/certificates?q=settings`); await admin.locator('input[name=issueOnWaiver]').check(); await admin.getByRole("button", { name: "Save settings" }).click();
      await admin.getByText(/Saved\. Changed: Issue on fee waiver/).waitFor();
      await record(admin, m2.id);
      await confirmDialog(admin, "Generate certificate", "Issue certificate");
      await admin.getByText(/Certificate issued\./).waitFor();
      let c2 = (await certs("pm2"))[0];
      ok(c2 && c2.basis === "waiver" && c2.waiverId && !c2.paymentId && (await db.payment.count({ where: { memberId: m2.id } })) === 0, "waiver certificate recorded as a payment");
      ok(/Fee waived/.test(await admin.locator('[data-cert-status="payment"]').innerText()), "panel shows the waiver as a payment");
      pass(6, "Fee waiver: not issued with the policy off; issued with it on, basis 'waiver', no payment created");

      // Reissue (authorised): old one verifies as replaced, the new one as valid
      await confirmDialog(admin, "Reissue", "Reissue certificate", "Name spelling corrected (test data)");
      await admin.getByText(/Certificate reissued/).waitFor();
      const l2 = await certs("pm2"); ok(l2.length === 2 && l2[0].status === "SUPERSEDED" && l2[1].status === "ISSUED" && l2[1].reissueOf === l2[0].id, "reissue records wrong");
      await vp.goto(`${B}${verifyPath(l2[0])}`); ok(await vp.locator('[data-cert-result="reissued"]').count() === 1, "replaced certificate still verifies");
      await vp.goto(`${B}${verifyPath(l2[1])}`); ok(await vp.locator('[data-cert-result="active"]').count() === 1, "reissued certificate not valid");
      ok(await admin.locator("[data-cert-history] tbody tr").count() === 2, "history not listed");

      // 11 — revoke: the QR now shows REVOKED; the PDF carries the overlay
      await record(admin, m1.id);
      await confirmDialog(admin, "Revoke", "Revoke certificate", "Issued in error during testing (test data)");
      await admin.getByText(/Certificate revoked/).waitFor();
      c1 = await db.membershipCertificate.findUnique({ where: { id: c1.id } });
      ok(c1.status === "REVOKED" && c1.current === null && c1.revokeReason.includes("test data"), "revocation not recorded");
      await vp.goto(`${B}${new URL(qr).pathname}`);
      ok(await vp.locator('[data-cert-result="revoked"]').count() === 1 && !/valid certificate/i.test(await vp.locator("[data-cert-result]").innerText()), "revoked certificate verifies");
      await vp.screenshot({ path: `${out}/verify-revoked-desktop.png`, fullPage: true });
      const rp = await admin.request.get(`${B}/api/certificates/${c1.id}/pdf`); const rt = pdfText(await rp.body()).replace(/\s+/g, " ");
      ok(/Revoked on \d{1,2} \w+ \d{4}\. This certificate is no longer valid\./.test(rt), "revoked PDF has no overlay note"); fs.copyFileSync(`${out}/tmp.pdf`, `${out}/certificate-revoked-test-data.pdf`);
      await p1.goto(`${B}/certificate`); await p1.getByText("Your certificate was revoked").waitFor();
      ok(await db.auditLog.findFirst({ where: { action: "certificate:revoke", target: m1.id } }), "revoke not audited");
      pass(11, "Revoked certificate's QR shows REVOKED (red); PDF overlaid; member told; audited");

      // 7c — concurrent issue attempts (double clicks, racing jobs) create exactly one certificate
      await record(admin, m1.id); await admin.waitForLoadState("networkidle");
      const codes = await admin.evaluate(async () => {
        const f = [...document.querySelectorAll("form")].find((x) => x.querySelector('input[name=op][value=issue]'));
        if (!f) return "no form";
        return Promise.all([1, 2, 3, 4, 5].map(() => fetch(location.href, { method: "POST", body: new FormData(f), redirect: "manual" }).then((r) => r.status)));
      });
      ok(Array.isArray(codes), `issue form missing: ${codes}`);
      const fresh = await until(async () => { const l = (await certs("pm1")).filter((c) => c.status === "ISSUED"); return l.length ? l : null; }, "concurrent issue");
      await sleep(1000);
      const after5 = (await certs("pm1")).filter((c) => c.status === "ISSUED");
      ok(after5.length === 1 && fresh.length === 1, `5 concurrent submits created ${after5.length} certificates (${codes})`);
      results.push("PASS  7c 5 simultaneous Generate submissions create exactly one certificate"); console.log("PASS 7c: concurrent submits");
      await db.membershipCertificate.update({ where: { id: fresh[0].id }, data: { status: "REVOKED", current: null, revokedAt: new Date(), revokedBy: "e2e", revokeReason: "race test cleanup (test data)" } });

      // Permissions: membership officer sees settings read-only; admin list and queues
      const off = await quick("goff", "gpass7");
      await off.goto(`${B}/admin/certificates?q=settings`); await off.getByText("Read only").waitFor();
      ok(await off.getByRole("button", { name: "Save settings" }).count() === 0, "officer can save settings");
      await admin.goto(`${B}/admin/certificates?q=issued`); await admin.locator(`[data-cert-row="${l2[1].certNo}"]`).waitFor();
      await admin.waitForTimeout(400); await admin.screenshot({ path: `${out}/admin-certificates-issued.png`, fullPage: true });
      await admin.goto(`${B}/admin/certificates?q=pending`); await admin.locator(`[data-pending-row="${m1.id}"]`).waitFor();
      await admin.screenshot({ path: `${out}/admin-certificates-pending.png`, fullPage: true });
      const vm = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
      await vm.goto(`${B}${verifyPath(l2[1])}`); await vm.locator('[data-cert-result="active"]').waitFor(); await vm.screenshot({ path: `${out}/verify-valid-mobile.png`, fullPage: true });
      ok(!errors.length, `page errors: ${errors.join(" | ")}`);
      fs.writeFileSync(`${out}/main-results.txt`, results.join("\n") + "\n");
      console.log("certificate e2e (main): PASS");
    }

    if (phase === "fail") {
      // 8 — email provider down: the certificate is still issued, delivery recorded as failed
      const admin = await quick("gsup", "gpass8");
      const m1 = await member("pm1");
      ok(!(await db.membershipCertificate.findUnique({ where: { current: m1.id } })), "run the main phase first (pm1 revoked)");
      await record(admin, m1.id);
      await confirmDialog(admin, "Generate certificate", "Issue certificate");
      await admin.getByText(/Certificate issued\./).waitFor();
      const c = await until(async () => { const x = await db.membershipCertificate.findUnique({ where: { current: m1.id } }); return x && x.deliveryStatus !== "pending" ? x : null; }, "delivery attempt", 30000);
      ok(c.status === "ISSUED" && c.deliveryStatus === "failed" && c.deliveryDetail, `delivery not marked failed: ${c.deliveryStatus}`);
      const v = await (await fetch(`${B}${verifyPath(c)}`)).text(); ok(v.includes('data-cert-result="active"'), "certificate not valid after email failure");
      await record(admin, m1.id); ok(/Delivery failed/.test(await admin.locator('[data-cert-status="email"]').innerText()), "panel does not show the failure");
      await admin.screenshot({ path: `${out}/admin-record-delivery-failed.png`, fullPage: true });
      await admin.goto(`${B}/admin/certificates?q=failed`); await admin.locator(`[data-cert-row="${c.certNo}"]`).waitFor();
      fs.writeFileSync(`${out}/fail-results.txt`, `PASS  8  Email failure keeps ${c.certNo} issued and valid; delivery "failed" shown to admins\n`);
      console.log("PASS 8: email failure keeps the certificate"); console.log("certificate e2e (fail): PASS");
    }

    if (phase === "after") {
      // 9b — resend after the provider recovers
      const admin = await quick("gsup", "gpass8");
      const m1 = await member("pm1");
      const c = await db.membershipCertificate.findUnique({ where: { current: m1.id } });
      ok(c && c.deliveryStatus === "failed", "run the fail phase first");
      await record(admin, m1.id);
      await confirmDialog(admin, "Resend email", "Send email");
      await admin.getByText("Certificate emailed again.").waitFor();
      const c2 = await db.membershipCertificate.findUnique({ where: { id: c.id } });
      ok(c2.deliveryStatus === "sent" && c2.deliveryDetail === "" && mails(c.certNo).length === 1, "resend after failure did not send");
      fs.writeFileSync(`${out}/after-results.txt`, `PASS  9b Resend after the failure delivers ${c.certNo} (status sent)\n`);
      console.log("PASS 9b: resend after failure"); console.log("certificate e2e (after): PASS");
      for (const u of ["pm1", "pm2"]) await reset(u, "TEMPORARY");
      const saved = fs.existsSync(`${out}/emails.json`) ? JSON.parse(fs.readFileSync(`${out}/emails.json`, "utf8")) : {};
      for (const [u, email] of Object.entries(saved)) await db.member.update({ where: { mobile: quickMobile(u) }, data: { email } });
      await db.certificateConfig.update({ where: { id: 1 }, data: { autoIssueOnline: false, issueOnWaiver: true, autoEmail: true } });
    }
  } finally {
    await b.close(); await db.$disconnect();
  }
})().catch((e) => { console.error("certificate e2e: FAIL", e.message); process.exit(1); });
