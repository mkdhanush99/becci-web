// 1:1 meetings end to end: request (connections only, validation, duplicate guard), propose a new time, accept,
// calendar file, day-before reminder, mark as met, decline with reason, cancel with reason, audit, phone layout.
// Needs members 9876500011 and 9876500013 and a server started with ALLOW_TEST_OTP=true EMAIL_TRANSPORT=capture CRON_SECRET=test-cron-secret.
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const B = 'http://localhost:3000';
const ok = (c, m) => { if (!c) throw new Error(m); };
const istDate = (ms) => new Date(Date.now() + ms).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

(async () => {
  if (process.env.APP_ENV === 'production') throw new Error('refusing to run against production');
  const out = process.argv[2] || '.';
  const db = new PrismaClient();
  const m1 = await db.member.findUnique({ where: { mobile: '9876500011' } });
  const m2 = await db.member.findUnique({ where: { mobile: '9876500013' } });
  ok(m1 && m2, 'missing test members');
  const pair = { OR: [{ requesterId: m1.id, inviteeId: m2.id }, { requesterId: m2.id, inviteeId: m1.id }] };
  await db.meeting.deleteMany({ where: pair });
  await db.otp.deleteMany({ where: { mobile: { in: [m1.mobile, m2.mobile] } } });
  if (!(await db.contactRequest.findFirst({ where: { status: 'approved', OR: [{ fromId: m1.id, toId: m2.id }, { fromId: m2.id, toId: m1.id }] } })))
    await db.contactRequest.create({ data: { fromId: m1.id, toId: m2.id, status: 'approved', expiresAt: new Date(Date.now() + 30 * 864e5), decidedAt: new Date() } });
  const stranger = await db.member.findFirst({ where: { id: { notIn: [m1.id, m2.id] }, role: 'member' } });
  if (stranger) await db.contactRequest.updateMany({ where: { status: 'approved', OR: [{ fromId: m1.id, toId: stranger.id }, { fromId: stranger.id, toId: m1.id }] }, data: { status: 'revoked' } });

  const b = await chromium.launch();
  const errs = [];
  const signIn = async (mobile, vp = { width: 1440, height: 1000 }) => {
    const ctx = await b.newContext({ viewport: vp }); const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(`${B}/sign-in`); await p.fill('#mobile', mobile); await p.getByRole('button', { name: 'Send code' }).click(); await p.waitForURL('**/verify-otp**');
    await p.getByLabel('Verification code').fill('1234'); await p.getByRole('button', { name: 'Verify and continue' }).click(); await p.waitForURL('**/dashboard');
    return { ctx, p };
  };
  const dlg = (p) => p.locator('[role=dialog],[role=alertdialog]');
  try {
    // 1. Request: validation, connections only, typed key by key.
    const a = await signIn(m1.mobile);
    await a.p.goto(`${B}/meetings`);
    await a.p.getByRole('button', { name: 'Request a 1:1' }).first().click();
    const opts = await a.p.locator('#m-peer option').evaluateAll((os) => os.map((o) => o.value));
    ok(opts.includes(m2.id), 'connection missing from Meet with');
    ok(!stranger || !opts.includes(stranger.id), 'unconnected member offered');
    await dlg(a.p).getByRole('button', { name: 'Send request' }).click();
    await dlg(a.p).getByText('Choose a connection to meet.').waitFor();
    await a.p.selectOption('#m-peer', m2.id);
    await a.p.locator('#m-topic').click(); await a.p.keyboard.type('Packaging supply for Sankranti', { delay: 15 });
    ok((await a.p.inputValue('#m-topic')) === 'Packaging supply for Sankranti', 'typing lost characters');
    await a.p.fill('#m-date', istDate(2 * 864e5)); await a.p.fill('#m-time', '11:00');
    await dlg(a.p).getByRole('button', { name: 'Online' }).click();
    await a.p.fill('#m-place', 'meet.example.com/abc');
    await dlg(a.p).getByRole('button', { name: 'Send request' }).click();
    await dlg(a.p).getByText('Paste the meeting link (it must start with https://).').waitFor();
    await a.p.fill('#m-place', 'https://meet.example.com/abc-defg');
    await a.p.fill('#m-agenda', 'Volumes for January, delivery to Vijayawada.');
    await dlg(a.p).getByRole('button', { name: 'Send request' }).click();
    await a.p.getByText('Waiting for Priya to answer.').waitFor();
    const mt = await db.meeting.findFirst({ where: { requesterId: m1.id, inviteeId: m2.id } });
    ok(mt && mt.status === 'requested' && mt.awaitingId === m2.id && /^MTG-\d{4}-\d{6}$/.test(mt.ref), 'request not stored');
    ok(await db.emailLog.findFirst({ where: { template: 'meeting', entity: `one2one:${mt.ref}:invited` } }), 'invitation email not queued');
    // Duplicate guard
    await a.p.getByRole('button', { name: 'Request a 1:1' }).first().click();
    await a.p.selectOption('#m-peer', m2.id); await a.p.fill('#m-topic', 'Second ask'); await dlg(a.p).getByRole('button', { name: 'In person' }).click(); await a.p.fill('#m-date', istDate(3 * 864e5)); await a.p.fill('#m-place', 'Ameerpet');
    await dlg(a.p).getByRole('button', { name: 'Send request' }).click();
    await dlg(a.p).getByText(/already a meeting request with Priya/).waitFor();
    await dlg(a.p).getByRole('button', { name: 'Cancel' }).click();
    await a.p.screenshot({ path: `${out}/one2one-requester.png`, fullPage: true });
    console.log('request + validation OK');

    // 2. Invitee: link hidden before acceptance; proposes a new time.
    const c = await signIn(m2.mobile);
    await c.p.goto(`${B}/meetings`);
    await c.p.getByRole('heading', { name: /Waiting for your answer/ }).waitFor();
    ok(!(await c.p.content()).includes('meet.example.com'), 'online link shown before acceptance');
    await c.p.getByRole('button', { name: 'Propose new time' }).click();
    await c.p.fill('#m-date', istDate(3 * 864e5)); await c.p.fill('#m-time', '15:00');
    await dlg(c.p).getByRole('button', { name: 'Send new time' }).click();
    await c.p.getByText('Waiting for Lakshmi to answer.').waitFor();
    const m1b = await db.meeting.findUnique({ where: { id: mt.id } });
    ok(m1b.awaitingId === m1.id && m1b.proposals === 1, 'proposal not stored');
    console.log('propose new time OK');

    // 3. Requester accepts; calendar file; join link.
    await a.p.reload();
    await a.p.getByText('New time proposed').waitFor();
    await a.p.getByRole('button', { name: 'Accept' }).click();
    await a.p.getByRole('link', { name: 'Add to calendar' }).waitFor();
    ok((await a.p.getByRole('link', { name: 'Join meeting' }).getAttribute('href')) === 'https://meet.example.com/abc-defg', 'join link wrong');
    const ics = await a.p.request.get(`${B}/api/meetings/${mt.id}/ics`);
    const icsText = await ics.text();
    ok(ics.status() === 200 && icsText.includes('BEGIN:VCALENDAR') && icsText.includes(`UID:${mt.ref}@becci.in`) && icsText.includes('Priya'), 'calendar file wrong');
    const anon = await (await b.newContext()).request.get(`${B}/api/meetings/${mt.id}/ics`);
    ok(anon.status() === 401, 'calendar file served without sign-in');
    await c.p.reload(); await c.p.getByRole('link', { name: 'Join meeting' }).waitFor();
    console.log('accept + calendar file OK');

    // 4. Day-before reminder (cron), once.
    const tomorrow11 = new Date(`${istDate(864e5)}T11:00:00+05:30`);
    await db.meeting.update({ where: { id: mt.id }, data: { startsAt: tomorrow11, remindedAt: null } });
    const cron = async () => (await (await b.newContext()).request.get(`${B}/api/cron/events`, { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } })).json();
    const r1 = await cron(); ok(r1.oneToOne && r1.oneToOne.reminded >= 1, 'reminder not sent: ' + JSON.stringify(r1));
    const r2 = await cron(); ok((await db.meeting.findUnique({ where: { id: mt.id } })).remindedAt && r2.oneToOne.reminded === 0, 'reminder sent twice');
    let mails = 0;
    for (let i = 0; i < 25 && mails < 2; i++) { mails = await db.emailLog.count({ where: { template: 'meeting', entity: { startsWith: `one2one:${mt.ref}:reminder` } } }); if (mails < 2) await new Promise((r) => setTimeout(r, 200)); }
    ok(mails >= 2, 'reminder emails missing');
    console.log('reminder OK');

    // 5. After the time: mark as met.
    await db.meeting.update({ where: { id: mt.id }, data: { startsAt: new Date(Date.now() - 2 * 36e5) } });
    await a.p.reload();
    await a.p.getByRole('heading', { name: /Did it happen/ }).waitFor();
    await a.p.getByRole('button', { name: 'We met' }).click();
    await a.p.getByText('Marked as met').waitFor();
    ok((await db.meeting.findUnique({ where: { id: mt.id } })).status === 'completed', 'not completed');
    console.log('mark as met OK');

    // 6. Decline with reason (in person request the other way).
    await c.p.goto(`${B}/meetings`);
    await c.p.getByRole('button', { name: 'Request a 1:1' }).first().click();
    await c.p.selectOption('#m-peer', m1.id); await c.p.fill('#m-topic', 'Export enquiry follow-up'); await c.p.fill('#m-date', istDate(4 * 864e5)); await c.p.fill('#m-time', '10:30'); await c.p.fill('#m-place', 'Begumpet Chamber Hall');
    await dlg(c.p).getByRole('button', { name: 'Send request' }).click();
    await c.p.getByText('Waiting for Lakshmi to answer.').waitFor();
    await a.p.reload();
    await a.p.getByRole('button', { name: 'Decline' }).click();
    await a.p.fill('#m-note', 'Travelling that week, next month works');
    await dlg(a.p).getByRole('button', { name: 'Decline' }).click();
    await a.p.getByText('Request declined').waitFor();
    await c.p.reload(); await c.p.locator('summary', { hasText: 'History' }).click();
    await c.p.getByText('Reason: Travelling that week, next month works').waitFor();
    console.log('decline with reason OK');

    // 7. Cancel an accepted meeting: reason required.
    await c.p.getByRole('button', { name: 'Request a 1:1' }).first().click();
    await c.p.selectOption('#m-peer', m1.id); await c.p.fill('#m-topic', 'Joint stall at the trade fair'); await c.p.fill('#m-date', istDate(5 * 864e5)); await c.p.fill('#m-time', '12:00'); await c.p.fill('#m-place', 'HITEX');
    await dlg(c.p).getByRole('button', { name: 'Send request' }).click(); await c.p.getByText('Waiting for Lakshmi to answer.').waitFor();
    await a.p.reload(); await a.p.getByRole('button', { name: 'Accept' }).click(); await a.p.getByRole('link', { name: 'Add to calendar' }).waitFor();
    await a.p.getByRole('button', { name: 'Cancel' }).first().click();
    await dlg(a.p).getByRole('button', { name: 'Cancel meeting' }).click();
    await dlg(a.p).getByText("Tell the other member why you're cancelling.").waitFor();
    await a.p.fill('#m-note', 'Stall booking fell through');
    await dlg(a.p).getByRole('button', { name: 'Cancel meeting' }).click();
    await a.p.getByText('Meeting cancelled').waitFor();
    console.log('cancel with reason OK');

    // 8. Audit trail.
    for (const act of ['one2one.request', 'one2one.propose', 'one2one.accept', 'one2one.complete', 'one2one.decline', 'one2one.cancel'])
      ok(await db.auditLog.findFirst({ where: { action: act, at: { gt: new Date(Date.now() - 36e5) } } }), `audit missing: ${act}`);
    console.log('audit OK');

    // 9. Phone layout.
    const ph = await signIn(m1.mobile, { width: 390, height: 844 });
    await ph.p.goto(`${B}/meetings`); await ph.p.waitForTimeout(600);
    ok(await ph.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'horizontal scroll on phone');
    await ph.p.screenshot({ path: `${out}/one2one-mobile.png`, fullPage: true });
    console.log('mobile OK');
    ok(!errs.length, 'page errors: ' + errs.join(' | '));
    console.log('ONE-TO-ONE PASS');
  } finally { await b.close(); await db.$disconnect(); }
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
