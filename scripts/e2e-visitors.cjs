// Visitor invitations end to end, local test data only (cleaned before and after): invite form validation and consent,
// send by SMS (captured) and email (captured), link only, resend rule (24 h), public invitation page with chapter
// meeting, legacy link redirect, invitation cookie for registration, opt-out stops sending, admin view (no emails), 390 px.
// Server: ALLOW_TEST_OTP=true EMAIL_TRANSPORT=capture SMS_TRANSPORT=capture SMS_CAPTURE_DIR=<dir>. Usage: node scripts/e2e-visitors.cjs <outdir>
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const { createHmac } = require('node:crypto');
const fs = require('node:fs');
const B = 'http://localhost:3000';
const ok = (c, m) => { if (!c) throw new Error(m); };
const key = (v) => createHmac('sha256', process.env.OTP_SECRET || 'dev').update(`optout:${v.trim().toLowerCase()}`).digest('hex');
const SMS = process.env.SMS_CAPTURE_DIR || '/tmp/becci-sms';
(async () => {
  if (process.env.APP_ENV === 'production') throw new Error('refusing to run against production');
  const out = process.argv[2] || '.'; fs.mkdirSync(out, { recursive: true });
  const db = new PrismaClient();
  const L = '9876500011', ADMIN = '9999999999';
  const lak = await db.member.findUnique({ where: { mobile: L } });
  const V = { suresh: '9876500091', meena: '9876500092', kiran: '9876500093' };
  const clean = async () => {
    await db.invitation.deleteMany({ where: { mobile: { in: Object.values(V) } } });
    await db.contactOptOut.deleteMany({ where: { key: { in: [...Object.values(V), 'meena.rao@example.in'].map(key) } } });
    await db.event.deleteMany({ where: { title: 'E2E Visitor Meet' } });
  };
  await clean();
  const ev = await db.event.create({ data: { title: 'E2E Visitor Meet', date: new Date(Date.now() + 4 * 864e5), location: 'Begumpet Chamber Hall', description: '', membersOnly: true } });
  await db.otp.deleteMany({ where: { mobile: { in: [L, ADMIN] } } });
  await db.member.updateMany({ where: { mobile: ADMIN }, data: { mfaSecret: '', mfaAt: null, mfaLastStep: 0, mfaFails: 0, mfaLockedUntil: null } });
  const b = await chromium.launch();
  const errs = [];
  const watch = (p) => p.on('pageerror', (e) => errs.push(e.message));
  const noH = async (p, l) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'horizontal scroll ' + l);
  try {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } }); const m = await ctx.newPage(); watch(m);
    await m.goto(`${B}/sign-in`); await m.fill('#mobile', L); await m.getByRole('button', { name: 'Send code' }).click(); await m.waitForURL('**/verify-otp**');
    await m.getByLabel('Verification code').fill('1234'); await m.getByRole('button', { name: 'Verify and continue' }).click(); await m.waitForURL('**/dashboard');
    await m.goto(`${B}/visitors`);
    const dlg = () => m.getByRole('dialog');
    // Validation and consent
    await m.getByRole('button', { name: 'Invite visitor' }).click();
    await dlg().getByRole('button', { name: 'Send invitation' }).click(); await dlg().getByText("Enter the visitor's full name.").waitFor();
    await m.fill('#v-name', 'Suresh Babu'); await m.fill('#v-mob', V.suresh); await m.selectOption('#v-event', String(ev.id));
    await dlg().getByRole('button', { name: 'Send invitation' }).click(); await dlg().getByText('Confirm the visitor agreed to receive this invitation from BECCI.').waitFor();
    await m.screenshot({ path: `${out}/vi-dialog.png` });
    await m.check('#v-consent'); await dlg().getByRole('button', { name: 'Send invitation' }).click();
    await m.getByText('Invitation sent.').first().waitFor();
    const card = (n) => m.getByRole('article', { name: n });
    await card('Suresh Babu').getByText(/^Sent by SMS/).waitFor(); await card('Suresh Babu').getByText('Invited to E2E Visitor Meet', { exact: false }).waitFor();
    const s1 = await db.invitation.findFirst({ where: { inviterId: lak.id, mobile: V.suresh } });
    ok(s1.sendCount === 1 && s1.channel === 'sms' && s1.consent && s1.eventId === ev.id, 'SMS invitation not recorded');
    const sms = fs.readdirSync(SMS).filter((f) => f.includes(V.suresh)).map((f) => JSON.parse(fs.readFileSync(`${SMS}/${f}`, 'utf8')));
    ok(sms.some((x) => x.link.endsWith(`/invite/${s1.token}`) && x.inviter === 'Lakshmi'), 'SMS not captured with link');
    // Email
    await m.getByRole('button', { name: 'Invite visitor' }).click();
    await m.fill('#v-name', 'Meena Rao'); await m.fill('#v-mob', V.meena); await m.fill('#v-email', 'meena.rao@example.in');
    await dlg().getByRole('radio', { name: /Send by email/ }).check(); await m.check('#v-consent');
    await dlg().getByRole('button', { name: 'Send invitation' }).click(); await card('Meena Rao').getByText(/^Sent by email/).waitFor();
    const me1 = await db.invitation.findFirst({ where: { inviterId: lak.id, mobile: V.meena } });
    ok(await db.emailLog.findFirst({ where: { template: 'visitorInvite', entity: `invite:${me1.id}:1`, status: 'sent' } }), 'invite email not sent');
    // Link only
    await m.getByRole('button', { name: 'Invite visitor' }).click();
    await m.fill('#v-name', 'Kiran Das'); await m.fill('#v-mob', V.kiran); await dlg().getByRole('radio', { name: /share the link myself/ }).check();
    await dlg().getByRole('button', { name: 'Create invite' }).click(); await card('Kiran Das').getByText('Link only: share it yourself').waitFor();
    ok((await db.invitation.findFirst({ where: { mobile: V.kiran } })).sendCount === 0, 'link-only invitation was sent');
    await m.screenshot({ path: `${out}/vi-list.png`, fullPage: true });
    // Resend: not before 24 h
    ok(!(await card('Suresh Babu').getByRole('button', { name: 'Send again by SMS' }).count()), 'resend offered within 24 h');
    await db.invitation.update({ where: { id: s1.id }, data: { sentAt: new Date(Date.now() - 25 * 36e5) } });
    await m.reload(); await card('Suresh Babu').getByRole('button', { name: 'Send again by SMS' }).click();
    await m.getByText('Invitation sent.').first().waitFor(); await card('Suresh Babu').getByText('(2 times)', { exact: false }).waitFor();
    console.log('invite, send, resend OK');

    // Visitor opens the invitation
    const vctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const v = await vctx.newPage(); watch(v);
    await v.goto(`${B}/invite/${s1.token}`);
    await v.getByRole('heading', { name: 'Namaste Suresh, Lakshmi Murthy invited you to BECCI' }).waitFor();
    await v.getByText('E2E Visitor Meet').waitFor(); await noH(v, 'invite 390');
    ok(!(await v.content()).includes(V.suresh), 'visitor mobile shown on the invitation');
    await v.screenshot({ path: `${out}/vi-invite-390.png`, fullPage: true });
    ok((await db.invitation.findUnique({ where: { id: s1.id } })).openedAt, 'open not recorded');
    await v.getByRole('link', { name: 'Start registration' }).click(); await v.waitForURL('**/register/details');
    const ck = (await vctx.cookies()).find((c) => c.name === 'becci_invite');
    ok(ck && ck.value === s1.token && ck.httpOnly, 'invitation cookie not set');
    await v.goto(`${B}/register?invite=${s1.token}`); await v.waitForURL(`**/invite/${s1.token}`);
    await v.goto(`${B}/invite/not-a-real-token-123`); await v.getByText('This invitation link is not valid').waitFor();
    await m.goto(`${B}/visitors`); await card('Suresh Babu').getByText('Opened', { exact: true }).waitFor();
    console.log('invitation page OK');

    // Opt-out stops sending
    await v.goto(`${B}/invite/${me1.token}/stop`); await v.getByRole('button', { name: 'Stop invitations' }).click();
    await v.getByRole('heading', { name: 'You will not get more invitations' }).waitFor();
    await db.invitation.update({ where: { id: me1.id }, data: { sentAt: new Date(Date.now() - 25 * 36e5) } });
    await m.reload(); await card('Meena Rao').getByRole('button', { name: /Send (again )?by email/ }).click();
    await m.getByText('This person asked BECCI not to send invitations.', { exact: false }).first().waitFor();
    ok((await db.invitation.findUnique({ where: { id: me1.id } })).sendCount === 1, 'sent after opt-out');
    console.log('opt-out OK');

    // Admin
    const actx = await b.newContext({ viewport: { width: 1440, height: 1000 } }); const a = await actx.newPage(); watch(a);
    await a.goto(`${B}/admin`); await a.waitForURL('**/admin/sign-in');
    await a.fill('#mobile', ADMIN); await a.getByRole('button', { name: 'Send code' }).click();
    await a.waitForURL('**/admin/sign-in?step=otp'); await a.fill('#code', '1234'); await a.getByRole('button', { name: 'Continue' }).click();
    await a.getByRole('heading', { name: /authenticator/ }).waitFor(); await a.fill('#totp', '000000'); await a.getByRole('button', { name: 'Verify and sign in' }).click(); await a.waitForURL(`${B}/admin`);
    await a.goto(`${B}/admin/visitors`); await a.getByRole('heading', { name: 'Visitors' }).waitFor(); await a.getByText('Suresh Babu').waitFor();
    const html = await a.content(); ok(!html.includes('meena.rao@example.in') && !html.includes(V.suresh), 'admin view shows visitor contact details');
    await a.screenshot({ path: `${out}/vi-admin.png`, fullPage: true });
    await a.setViewportSize({ width: 390, height: 844 }); await a.reload(); await noH(a, 'admin 390');
    await m.setViewportSize({ width: 390, height: 844 }); await m.reload(); await noH(m, 'visitors 390');
    ok(!errs.length, 'page errors: ' + errs.join(' | '));
    console.log('VISITORS PASS');
  } finally {
    await clean();
    await b.close(); await db.$disconnect();
  }
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
