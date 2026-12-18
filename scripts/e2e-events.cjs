// Events upgrade end to end, local test data only (cleaned before and after): admin creates events (validation keeps
// typed values), members register and get a personal entry pass (page, email, QR image), cancel a registration,
// organiser checks in by scanned pass, typed reference and from the register, day-of rule, day-before reminder
// cron (idempotent, secret required), event cancellation tells members, audit, 390 px layouts.
// Server: ALLOW_TEST_OTP=true EMAIL_TRANSPORT=capture CRON_SECRET=test-cron-secret. Usage: node scripts/e2e-events.cjs <outdir>
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const { createHmac } = require('node:crypto');
const fs = require('node:fs');
const B = 'http://localhost:3000';
const CRON = process.env.CRON_SECRET || 'test-cron-secret';
const ok = (c, m) => { if (!c) throw new Error(m); };
const sig = (e, m) => createHmac('sha256', process.env.OTP_SECRET || 'dev').update(`event-pass:${e}:${m}`).digest('base64url').slice(0, 16);
const pass = (e, m) => `${e}-${m}-${sig(e, m)}`;
const ref = (e, m) => `EVT-${e}-${m.slice(-6).toUpperCase()}`;
const ist = (d) => new Date(d.getTime() + 5.5 * 36e5).toISOString().slice(0, 16);
(async () => {
  if (process.env.APP_ENV === 'production') throw new Error('refusing to run against production');
  const out = process.argv[2] || '.'; fs.mkdirSync(out, { recursive: true });
  const db = new PrismaClient();
  const L = '9876500011', P = '9876500013', ADMIN = '9999999999';
  const lak = await db.member.findUnique({ where: { mobile: L } }), pri = await db.member.findUnique({ where: { mobile: P } });
  const clean = async () => {
    const evs = await db.event.findMany({ where: { title: { startsWith: 'E2E Event' } }, select: { id: true } });
    await db.post.deleteMany({ where: { kind: 'EVENT_RSVP', title: { in: evs.map((e) => `event:${e.id}`) } } });
    await db.notification.deleteMany({ where: { memberId: { in: [lak.id, pri.id] }, title: { contains: 'E2E Event' } } });
    await db.event.deleteMany({ where: { id: { in: evs.map((e) => e.id) } } });
  };
  await clean();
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
  try {
    // Admin: create with validation, then a real event
    const actx = await b.newContext({ viewport: { width: 1440, height: 1000 } }); const a = await actx.newPage(); watch(a);
    await a.goto(`${B}/admin`); await a.waitForURL('**/admin/sign-in');
    await a.fill('#mobile', ADMIN); await a.getByRole('button', { name: 'Send code' }).click();
    await a.waitForURL('**/admin/sign-in?step=otp'); await a.fill('#code', '1234'); await a.getByRole('button', { name: 'Continue' }).click();
    await a.getByRole('heading', { name: /authenticator/ }).waitFor(); await a.fill('#totp', '000000'); await a.getByRole('button', { name: 'Verify and sign in' }).click(); await a.waitForURL(`${B}/admin`);
    await a.goto(`${B}/admin/meetings`); await a.getByRole('heading', { name: 'Chapter events' }).waitFor();
    await a.fill('#ev-title', 'E2E'); await a.fill('#ev-date', ist(new Date(Date.now() + 3 * 36e5))); await a.fill('#ev-loc', 'Begumpet Chamber Hall');
    await a.getByRole('button', { name: 'Create event' }).click(); await a.getByText('Enter a title (at least 4 characters).').waitFor();
    ok((await a.inputValue('#ev-loc')) === 'Begumpet Chamber Hall', 'typed value lost');
    await a.fill('#ev-title', 'E2E Event Today'); await a.fill('#ev-date', ist(new Date(Date.now() + 3 * 36e5)));
    await a.getByRole('button', { name: 'Create event' }).click(); await a.waitForURL(/admin\/meetings\/\d+\?done=created/);
    await a.getByText('Event created').waitFor();
    const today = Number(a.url().match(/meetings\/(\d+)/)[1]);
    await db.event.update({ where: { id: today }, data: { date: new Date(Date.now() + 60_000) } }); // keep it "today" near midnight
    const tom = new Date(Date.now() + 864e5); const tomorrowIst = new Date(`${ist(tom).slice(0, 10)}T10:00:00+05:30`);
    const tomorrow = (await db.event.create({ data: { title: 'E2E Event Tomorrow', date: tomorrowIst, location: 'AltF Green Tower', description: 'Referral round', membersOnly: true } })).id;
    const later = (await db.event.create({ data: { title: 'E2E Event Later', date: new Date(Date.now() + 5 * 864e5), location: 'Online', description: '', membersOnly: true } })).id;
    await a.screenshot({ path: `${out}/ev-admin-created.png`, fullPage: true });
    console.log('admin create OK');

    // Member registers for two events, opens the pass
    const m = await sign(L, { width: 1440, height: 1000 });
    await m.goto(`${B}/meetings?tab=calendar`);
    for (const t of ['E2E Event Today', 'E2E Event Tomorrow']) {
      const row = m.locator('li', { hasText: t });
      await row.getByRole('button', { name: 'Register' }).click(); await row.getByText('Registered', { exact: true }).waitFor();
    }
    await m.getByText('Registered. Your entry pass is ready.').first().waitFor();
    await new Promise((r) => setTimeout(r, 1200));
    ok(await db.emailLog.findFirst({ where: { memberId: lak.id, template: 'eventTicket', entity: { startsWith: `ticket:${today}:` } } }), 'ticket email not logged');
    ok(await db.notification.findFirst({ where: { memberId: lak.id, title: 'Registered: E2E Event Today' } }), 'registration notification missing');
    await m.screenshot({ path: `${out}/ev-calendar.png`, fullPage: true });
    await m.locator('li', { hasText: 'E2E Event Today' }).getByRole('link', { name: 'Entry pass' }).click(); await m.waitForURL(`**/meetings/pass/${today}`);
    await m.getByText(ref(today, lak.id)).waitFor(); ok(await m.locator('[role=img] svg').count(), 'pass QR missing');
    await m.getByText('Show this at the registration desk').waitFor();
    await m.screenshot({ path: `${out}/ev-pass.png`, fullPage: true });
    // QR image route: valid pass only
    const img = await m.request.get(`${B}/api/events/pass?c=${encodeURIComponent(pass(today, lak.id))}`);
    ok(img.status() === 200 && img.headers()['content-type'] === 'image/png', 'pass image not served');
    ok((await m.request.get(`${B}/api/events/pass?c=${encodeURIComponent(((c) => c.slice(0, -1) + (c.endsWith('x') ? 'y' : 'x'))(pass(today, lak.id)))}`)).status() === 404, 'tampered pass served');
    // Another member's pass page is not theirs: Priya is not registered
    const p = await sign(P, { width: 1280, height: 900 });
    await p.goto(`${B}/meetings/pass/${today}`); await p.getByText('You are not registered').waitFor();
    ok(!(await p.content()).includes(ref(today, lak.id)), 'other member saw a pass');
    // Priya registers then cancels with confirmation
    await p.goto(`${B}/meetings?tab=calendar`);
    const prow = p.locator('li', { hasText: 'E2E Event Today' });
    await prow.getByRole('button', { name: 'Register' }).click(); await prow.getByRole('link', { name: 'Entry pass' }).waitFor();
    await prow.getByRole('button', { name: 'Cancel registration' }).click();
    await p.getByRole('dialog').getByRole('button', { name: 'Cancel registration' }).click();
    await p.getByText('Registration cancelled').first().waitFor(); await prow.getByRole('button', { name: 'Register' }).waitFor();
    const st0 = JSON.parse((await db.post.findFirst({ where: { kind: 'EVENT_RSVP', title: `event:${today}` } })).body);
    ok(st0.rsvps[pri.id] === 'DECLINED', 'cancellation not stored');
    console.log('register, pass, cancel registration OK');

    // Organiser: scanned pass opens the event with the pass filled in; confirm
    await a.goto(`${B}/admin/meetings/${today}?pass=${encodeURIComponent(pass(today, lak.id))}`);
    ok((await a.inputValue('#pass')) === pass(today, lak.id), 'pass not prefilled');
    await a.getByRole('button', { name: 'Check in', exact: true }).click(); await a.getByText(`${lak.name} is checked in`).waitFor();
    await a.getByRole('button', { name: 'Check in', exact: true }).click(); await a.getByText(`${lak.name} was already checked in`).waitFor();
    await a.fill('#pass', pass(today, lak.id).slice(0, -2) + 'zz'); await a.getByRole('button', { name: 'Check in', exact: true }).click();
    await a.getByText('This pass is not valid.', { exact: false }).waitFor();
    await a.fill('#pass', pass(tomorrow, lak.id)); await a.getByRole('button', { name: 'Check in', exact: true }).click(); await a.getByText('This pass is for a different event.').waitFor();
    await a.fill('#pass', ref(today, pri.id)); await a.getByRole('button', { name: 'Check in', exact: true }).click(); await a.getByText(/No registration matches/).waitFor();
    // Priya registers again; typed reference works; then register check-in path tested on a fresh registration
    await prow.getByRole('button', { name: 'Register' }).click(); await prow.getByRole('link', { name: 'Entry pass' }).waitFor();
    await a.reload(); await a.getByRole('button', { name: `Check in ${pri.name}` }).click();
    await a.getByText('by organiser').waitFor();
    await a.getByText('2 RSVP Going · 2 Checked in').waitFor();
    await a.screenshot({ path: `${out}/ev-admin-checkin.png`, fullPage: true });
    ok(await db.auditLog.findFirst({ where: { action: 'event.checkin_pass', target: `event:${today}` } }), 'pass check-in not audited');
    ok(await db.auditLog.findFirst({ where: { action: 'event.checkin_admin', target: `event:${today}` } }), 'register check-in not audited');
    // Member sees it; can no longer cancel
    await m.goto(`${B}/meetings/pass/${today}`); await m.getByText(/^Checked in · /).waitFor();
    await m.goto(`${B}/meetings?tab=calendar`); ok(!(await m.locator('li', { hasText: 'E2E Event Today' }).getByRole('button', { name: 'Cancel registration' }).count()), 'cancel shown after check-in');
    // Day-of rule
    await a.goto(`${B}/admin/meetings/${later}`); await a.getByText('Check-in opens on the day of the event.').waitFor();
    await a.goto(`${B}/admin/meetings/${tomorrow}`); await a.getByText('Check-in opens on the day of the event.').waitFor();
    console.log('organiser check-in OK');

    // Reminder cron
    ok((await m.request.get(`${B}/api/cron/events`)).status() === 403, 'cron open without secret');
    const r1 = await (await m.request.get(`${B}/api/cron/events`, { headers: { authorization: `Bearer ${CRON}` } })).json();
    ok(r1.reminded >= 1, 'no reminders sent: ' + JSON.stringify(r1));
    await new Promise((r) => setTimeout(r, 1200));
    const n1 = await db.emailLog.count({ where: { template: 'eventReminder', entity: `event-reminder:${tomorrow}`, memberId: lak.id } });
    await m.request.get(`${B}/api/cron/events`, { headers: { authorization: `Bearer ${CRON}` } }); await new Promise((r) => setTimeout(r, 1200));
    const n2 = await db.emailLog.count({ where: { template: 'eventReminder', entity: `event-reminder:${tomorrow}`, memberId: lak.id } });
    ok(n1 === 1 && n2 === 1, `reminder not idempotent (${n1}, ${n2})`);
    ok(!(await db.emailLog.findFirst({ where: { template: 'eventReminder', entity: `event-reminder:${later}` } })), 'reminder sent for a later event');
    console.log('reminder cron OK');

    // Cancel an event: reason required, members told
    await a.goto(`${B}/admin/meetings/${tomorrow}`); await a.getByRole('button', { name: 'Cancel event' }).click();
    const dlg = a.getByRole('alertdialog'); await dlg.getByText('1 member who registered or said maybe will be told').waitFor();
    await dlg.getByRole('button', { name: 'Cancel event' }).click(); await dlg.getByText('Tell members why the event is cancelled.').waitFor();
    await dlg.locator('#reason').fill('Venue unavailable because of the city marathon.'); await dlg.getByRole('button', { name: 'Cancel event' }).click();
    await a.waitForURL(/done=cancelled/); await a.getByText('Venue unavailable because of the city marathon.').first().waitFor();
    ok(!(await a.getByRole('button', { name: 'Cancel event' }).count()), 'cancel still offered');
    await a.screenshot({ path: `${out}/ev-admin-cancelled.png`, fullPage: true });
    await new Promise((r) => setTimeout(r, 1200));
    ok(await db.emailLog.findFirst({ where: { memberId: lak.id, template: 'meeting', entity: `event-cancel:${tomorrow}` } }), 'cancellation email not logged');
    ok(await db.notification.findFirst({ where: { memberId: lak.id, title: 'Event cancelled: E2E Event Tomorrow' } }), 'cancellation notification missing');
    ok(await db.auditLog.findFirst({ where: { action: 'event.cancel', target: `event:${tomorrow}` } }), 'cancel not audited');
    await m.goto(`${B}/meetings?tab=calendar`);
    const crow = m.locator('li', { hasText: 'E2E Event Tomorrow' });
    await crow.getByText('Cancelled', { exact: true }).waitFor(); ok(!(await crow.getByRole('button').count()), 'cancelled event still has actions');
    await m.goto(`${B}/meetings/pass/${tomorrow}`); await m.getByText('This event was cancelled').waitFor();
    // Past and cancelled tab
    await a.goto(`${B}/admin/meetings?view=past`); await a.getByRole('link', { name: 'E2E Event Tomorrow' }).waitFor();
    console.log('cancel event OK');

    // Members cannot reach the admin event page
    await m.goto(`${B}/admin/meetings/${today}`); await m.waitForURL('**/admin/sign-in**');

    // 390 px
    await m.setViewportSize({ width: 390, height: 844 });
    await m.goto(`${B}/meetings?tab=calendar`); await noH(m, 'calendar 390'); await m.screenshot({ path: `${out}/ev-calendar-390.png`, fullPage: true });
    await m.goto(`${B}/meetings/pass/${today}`); await noH(m, 'pass 390'); await m.screenshot({ path: `${out}/ev-pass-390.png`, fullPage: true });
    await a.setViewportSize({ width: 390, height: 844 });
    await a.goto(`${B}/admin/meetings/${today}`); await noH(a, 'admin event 390'); await a.screenshot({ path: `${out}/ev-admin-390.png`, fullPage: true });
    await a.goto(`${B}/admin/meetings`); await noH(a, 'admin list 390');
    ok(!errs.length, 'page errors: ' + errs.join(' | '));
    console.log('EVENTS PASS');
  } finally {
    await clean();
    await b.close(); await db.$disconnect();
  }
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
