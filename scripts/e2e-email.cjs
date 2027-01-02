// Communication system end-to-end against a production build started with:
//   EMAIL_TRANSPORT=capture EMAIL_CAPTURE_DIR=<dir> RESEND_WEBHOOK_SECRET=<whsec_…> CRON_SECRET=<s>
//   ADMIN_ALERT_EMAILS="support:support-desk@example.in;membership:officer@example.in;default:ops@example.in" ALLOW_TEST_OTP=true
// Synthetic recipients only (@example.in). Covers email OTP, rate limit, support + admin alert, suspension emails,
// preferences, duplicate prevention, invalid address, webhook verification, bounce suppression, digest auth.
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const fs = require("fs");
const { createHmac } = require("crypto");
const B = "http://localhost:3000";
const ok = (c, m) => { if (!c) throw new Error(m); };
const DIR = process.env.EMAIL_CAPTURE_DIR, WH = process.env.RESEND_WEBHOOK_SECRET, CRON = process.env.CRON_SECRET;
const mails = () => fs.existsSync(DIR) ? fs.readdirSync(DIR).map((f) => ({ f, ...JSON.parse(fs.readFileSync(`${DIR}/${f}`, "utf8")) })) : [];
const waitMail = async (pred, what) => { for (let i = 0; i < 40; i++) { const m = mails().find(pred); if (m) return m; await new Promise((r) => setTimeout(r, 250)); } throw new Error(`no captured email: ${what}`); };

(async () => {
  fs.rmSync(DIR, { recursive: true, force: true });
  const db = new PrismaClient(), b = await chromium.launch();
  const MOBILE = "9876500013";
  const m = await db.member.findUnique({ where: { mobile: MOBILE } });
  const email = "priya.test@example.in";
  const data = JSON.parse(m.data); data.bdp = { ...(data.bdp ?? {}), emailPrefs: { categories: {} } };
  data.emailConfirmed = { email }; // codes go by email only to a confirmed address
  await db.member.update({ where: { id: m.id }, data: { email, status: "ACTIVE", data: JSON.stringify(data) } });
  await db.otp.deleteMany({ where: { mobile: { in: [MOBILE, "9999999999"] } } });
  await db.emailLog.deleteMany({}); await db.emailSuppression.deleteMany({});

  // 1. Email OTP: sign in, switch to email, read the captured code, verify.
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } }); const p = await ctx.newPage(); global.__p = p;
  await p.goto(`${B}/sign-in`); await p.fill("#mobile", MOBILE); await p.getByRole("button", { name: "Send code" }).click();
  await p.waitForURL("**/verify-otp**");
  await db.otp.updateMany({ where: { mobile: MOBILE }, data: { createdAt: new Date(Date.now() - 120_000) } }); // skip the 60 s cool-down
  await p.reload(); await p.getByRole("button", { name: "Email me the code instead" }).click();
  await p.getByText(/sent the code there/).waitFor();
  const otpMail = await waitMail((x) => x.template === "otp" && x.to === email, "otp");
  const code = otpMail.text.match(/Verification code: (\d{6})/)[1];
  ok(otpMail.subject.includes(code) && /5 minutes/.test(otpMail.text), "otp email content");
  const otpLog = await db.emailLog.findFirst({ where: { template: "otp" } });
  ok(otpLog && !JSON.stringify(otpLog).includes(code), "OTP stored in delivery log");
  ok((await db.otp.findFirst({ where: { mobile: MOBILE }, orderBy: { createdAt: "desc" } })).channel === "email", "otp channel not email");
  await p.getByLabel("Verification code").fill(code); await p.getByRole("button", { name: "Verify and continue" }).click();
  await p.waitForURL("**/dashboard");
  console.log("email OTP OK");

  // 2. OTP rate limit per number (5 per hour)
  await db.otp.deleteMany({ where: { mobile: MOBILE } });
  await db.otp.createMany({ data: Array.from({ length: 5 }, () => ({ mobile: MOBILE, codeHash: "x", expiresAt: new Date(Date.now() + 6e5), createdAt: new Date(Date.now() - 120_000) })) });
  const p2 = await (await b.newContext()).newPage();
  await p2.goto(`${B}/sign-in`); await p2.fill("#mobile", MOBILE); await p2.getByRole("button", { name: "Send code" }).click();
  await p2.getByText(/Too many OTP requests/).waitFor();
  await db.otp.deleteMany({ where: { mobile: MOBILE } });
  console.log("OTP rate limit OK");

  // 3. Support ticket → member confirmation + support-group admin alert (no message body in either)
  await p.goto(`${B}/support`);
  await p.waitForLoadState("networkidle");
  await p.getByRole("button", { name: "New support ticket" }).click();
  await p.fill("#tk-subject", "E2E email test ticket");
  await p.fill("#tk-body", "Private body text that must not be emailed.");
  await p.getByRole("button", { name: "Submit ticket" }).click();
  const tm = await waitMail((x) => x.template === "ticketReceived" && x.to === email, "ticketReceived");
  const am = await waitMail((x) => x.template === "adminAlert" && x.to === "support-desk@example.in", "support admin alert");
  ok(!tm.html.includes("Private body text") && !am.html.includes("Private body text"), "ticket body leaked into email");
  ok(!am.html.includes(MOBILE) && !am.html.includes(email), "admin alert contains contact data");
  console.log("support emails OK");

  // 4. Preferences + digest + duplicate prevention + cron auth
  ok((await (await p.request.get(`${B}/api/cron/digest`)).status()) === 403, "digest without secret not refused");
  await db.notification.create({ data: { memberId: m.id, title: "E2E digest item", body: "" } });
  const run = async () => (await (await p.request.get(`${B}/api/cron/digest`, { headers: { authorization: `Bearer ${CRON}` } })).json());
  ok((await run()).sent === 0, "digest sent while preference off");
  await p.goto(`${B}/settings/communication`);
  await p.getByRole("switch", { name: "Weekly activity digest" }).check({ force: true });
  await p.getByRole("button", { name: "Save email preferences" }).click(); await p.getByText("Email preferences saved").waitFor();
  ok((await run()).sent === 1, "digest not sent after opting in");
  ok((await run()).sent === 0, "digest sent twice in the same week (duplicate)");
  ok((await db.emailLog.count({ where: { template: "digest", status: "sent" } })) === 1, "duplicate digest logged");
  console.log("preferences, digest, duplicate prevention OK");

  // 5. Admin suspension/restore → lifecycle emails
  const adm = await (await b.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
  await adm.goto(`${B}/admin/sign-in`); await adm.fill("#mobile", "9999999999"); await adm.getByRole("button", { name: "Send code" }).click();
  await adm.waitForURL("**step=otp"); await adm.fill("#code", "1234"); await adm.getByRole("button", { name: "Continue" }).click();
  await adm.fill("#totp", "000000"); await adm.getByRole("button", { name: "Verify and sign in" }).click(); await adm.waitForURL(`${B}/admin`);
  await adm.goto(`${B}/admin/members/${m.id}`);
  await adm.getByRole("button", { name: "Suspend…" }).click(); await adm.fill("textarea[name=body]", "E2E suspension"); await adm.getByRole("button", { name: "Suspend account" }).click();
  await adm.getByRole("button", { name: "Restore…" }).waitFor();
  await waitMail((x) => x.template === "suspended" && x.subject.includes("suspended"), "suspension email");
  await adm.getByRole("button", { name: "Restore…" }).click(); await adm.fill("textarea[name=body]", "E2E restore"); await adm.getByRole("button", { name: "Restore account" }).click();
  await adm.getByRole("button", { name: "Suspend…" }).waitFor();
  await waitMail((x) => x.template === "suspended" && x.subject.includes("restored"), "restore email");
  ok(!mails().some((x) => x.template === "welcome"), "welcome letter sent on restore");
  console.log("membership lifecycle emails OK");

  // 6. Communications console shows the log; template preview renders
  await adm.goto(`${B}/admin/communications`); await adm.getByText("ticketReceived").first().waitFor();
  await adm.goto(`${B}/admin/communications/preview?t=welcome`); await adm.getByText("[Sample] Welcome letter").waitFor();
  console.log("communications console OK");

  // 7. Invalid address → skipped, never sent
  await db.member.update({ where: { id: m.id }, data: { email: "not-an-email" } });
  await db.notification.create({ data: { memberId: m.id, title: "E2E digest item 2", body: "" } });
  await db.emailLog.deleteMany({ where: { template: "digest" } });
  ok((await run()).sent === 0, "sent to invalid address");
  ok((await db.emailLog.findFirst({ where: { template: "digest" } })).detail === "no valid email address", "invalid address not logged as skipped");
  await db.member.update({ where: { id: m.id }, data: { email } });
  console.log("invalid address OK");

  // 8. Webhook: invalid signature refused; valid bounce updates the log and suppresses the address
  const log = await db.emailLog.findFirst({ where: { template: "ticketReceived" } });
  await db.emailLog.update({ where: { id: log.id }, data: { providerId: "e2e-provider-id" } });
  const body = JSON.stringify({ type: "email.bounced", data: { email_id: "e2e-provider-id", to: [email], bounce: { type: "Permanent" } } });
  const ts = String(Math.floor(Date.now() / 1000));
  const sig = createHmac("sha256", Buffer.from(WH.slice(6), "base64")).update(`msg_e2e.${ts}.${body}`).digest("base64");
  const bad = await p.request.post(`${B}/api/webhooks/resend`, { data: body, headers: { "content-type": "application/json", "svix-id": "msg_e2e", "svix-timestamp": ts, "svix-signature": "v1,AAAA" } });
  ok(bad.status() === 401, `bad signature status ${bad.status()}`);
  const good = await p.request.post(`${B}/api/webhooks/resend`, { data: body, headers: { "content-type": "application/json", "svix-id": "msg_e2e", "svix-timestamp": ts, "svix-signature": `v1,${sig}` } });
  ok(good.status() === 200, `webhook status ${good.status()}`);
  ok((await db.emailLog.findUnique({ where: { id: log.id } })).status === "bounced", "bounce not recorded");
  ok(await db.emailSuppression.findUnique({ where: { email } }), "bounced address not suppressed");
  await waitMail((x) => x.template === "adminAlert" && x.to === "ops@example.in" && x.subject.includes("delivery failure"), "delivery failure alert (default group)");
  await db.notification.create({ data: { memberId: m.id, title: "E2E digest item 3", body: "" } });
  await db.emailLog.deleteMany({ where: { template: "digest" } });
  await run();
  ok((await db.emailLog.findFirst({ where: { template: "digest" } })).status === "suppressed", "suppressed address emailed");
  await db.emailSuppression.deleteMany({});
  console.log("webhook + suppression OK");

  await b.close(); await db.$disconnect();
  console.log("EMAIL E2E PASS");
})().catch((e) => { console.error("FAIL:", e.message); if (global.__p) global.__p.screenshot({ path: "/tmp/claude-0/e2e-email-fail.png" }).finally(() => process.exit(1)); else process.exit(1); });
