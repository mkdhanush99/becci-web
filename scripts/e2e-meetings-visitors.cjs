// Meetings (1:1, Calendar, RSVP, QR Attendance) & Visitors E2E test at 1440px and 390px.
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const B = 'http://localhost:3000';
const ok = (c, m) => { if (!c) throw new Error(m); };

(async () => {
  if (process.env.APP_ENV === 'production') throw new Error('refusing to run against production');
  const out = process.argv[2] || '.';
  const db = new PrismaClient();
  const m1 = await db.member.findUnique({ where: { mobile: '9876500011' } });
  const m2 = await db.member.findUnique({ where: { mobile: '9876500013' } });
  ok(m1 && m2, 'missing test members 9876500011/13');

  await db.event.deleteMany({ where: { title: 'Hyderabad Chapter Monthly Meet' } });
  await db.post.deleteMany({ where: { kind: 'MEETING_1TO1', title: 'Packaging intro 1:1' } });
  await db.invitation.deleteMany({ where: { inviterId: m1.id, mobile: '9876500099' } });
  await db.otp.deleteMany({ where: { mobile: { in: ['9876500011', '9876500013', '9999999999'] } } });

  const b = await chromium.launch();
  const signIn = async (mobile, vp, expectUrl = '**/dashboard') => {
    const ctx = await b.newContext({ viewport: vp }); const p = await ctx.newPage(); global.__p = p;
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(`${B}/sign-in`); await p.waitForLoadState('networkidle'); await p.fill('#mobile', mobile);
    await p.getByRole('button', { name: 'Send code' }).click(); await p.waitForURL('**/verify-otp**');
    await p.getByLabel('Verification code').fill('1234'); await p.getByRole('button', { name: 'Verify and continue' }).click();
    await p.waitForURL(/admin$/.test(expectUrl) ? '**/admin/sign-in' : expectUrl); if (/admin$/.test(expectUrl)) { await p.fill('#totp', '000000'); await p.getByRole('button', { name: 'Verify and sign in' }).click(); await p.waitForURL(expectUrl); }; return { ctx, p, errs };
  };

  // 1. Admin creates chapter meeting & QR check-in URL
  const adm = await signIn('9999999999', { width: 1440, height: 1024 }, '**/admin');
  await adm.p.goto(`${B}/admin/meetings`);
  const soon = new Date(Date.now() + 5.5 * 36e5 + 2 * 36e5).toISOString().slice(0, 16);
  await adm.p.fill('input[name="title"]', 'Hyderabad Chapter Monthly Meet');
  await adm.p.fill('input[name="date"]', soon);
  await adm.p.fill('input[name="location"]', 'Begumpet Chamber Hall');
  await adm.p.fill('textarea[name="description"]', 'Monthly business networking and referral exchange.');
  await adm.p.getByRole('button', { name: 'Create event' }).click();
  await adm.p.waitForURL(/admin\/meetings\/\d+/);
  // Check-in is day-of: keep the event today in Indian time even near midnight.
  const evId = Number(adm.p.url().match(/meetings\/(\d+)/)[1]);
  await db.event.update({ where: { id: evId }, data: { date: new Date(Date.now() + 60_000) } });
  await adm.p.reload();
  await adm.p.getByRole('heading', { name: 'Hyderabad Chapter Monthly Meet' }).waitFor();
  const checkinLine = await adm.p.getByText(/Check-in URL:/).first().textContent();
  const checkinUrl = checkinLine.replace('Check-in URL:', '').trim();
  console.log('admin meeting & QR OK');

  // 2. Member 1 requests 1:1, RSVPs Going, checks in via QR, invites visitor
  const u1 = await signIn('9876500011', { width: 1440, height: 1024 });
  await u1.p.goto(`${B}/meetings`);
  await u1.p.getByRole('button', { name: 'Request 1:1 meeting' }).click();
  await u1.p.selectOption('#m-peer', m2.id);
  await u1.p.fill('#m-title', 'Packaging intro 1:1');
  await u1.p.fill('#m-dt', '2026-12-18T15:00');
  await u1.p.fill('#m-loc', 'Begumpet Cafe');
  await u1.p.getByRole('button', { name: 'Send request' }).click();
  await u1.p.getByText('Packaging intro 1:1').waitFor();
  await u1.p.screenshot({ path: `${out}/meetings-1to1-desktop.png`, fullPage: true });

  await u1.p.getByRole('tab', { name: /Chapter Calendar/ }).click();
  await u1.p.getByText('Hyderabad Chapter Monthly Meet').waitFor();
  await u1.p.locator('li', { hasText: 'Hyderabad Chapter Monthly Meet' }).getByRole('button', { name: 'Register' }).click();
  await u1.p.getByText('Registered. Your entry pass is ready.').waitFor();

  await u1.p.goto(checkinUrl);
  await u1.p.getByText('Attendance recorded').waitFor();
  console.log('1:1 request, RSVP & QR check-in OK');

  await u1.p.goto(`${B}/visitors`);
  await u1.p.getByRole('button', { name: 'Invite visitor' }).click();
  await u1.p.fill('#v-name', 'Ramesh Kumar');
  await u1.p.fill('#v-mob', '9876500099');
  await u1.p.getByRole('dialog').getByRole('radio', { name: /share the link myself/ }).check();
  await u1.p.getByRole('button', { name: 'Create invite' }).click();
  await u1.p.getByText('Ramesh Kumar').waitFor();
  await u1.p.getByRole('button', { name: 'Follow-up' }).first().click();
  await u1.p.fill('#vf-date', '2026-12-19');
  await u1.p.getByRole('button', { name: 'Save' }).click();
  await u1.p.getByText('Follow-up saved').waitFor();
  await u1.p.screenshot({ path: `${out}/visitors-desktop.png`, fullPage: true });
  console.log('visitors & follow-up OK');

  // 3. Member 2 confirms 1:1
  const u2 = await signIn('9876500013', { width: 1440, height: 1024 });
  await u2.p.goto(`${B}/meetings`);
  await u2.p.getByRole('button', { name: 'Confirm' }).first().click();
  await u2.p.getByText('Confirmed', { exact: true }).first().waitFor();
  console.log('1:1 confirm OK');

  // 4. Admin sees attendance & visitor
  await adm.p.goto(`${B}/admin/meetings/${evId}`);
  await adm.p.getByText('1 RSVP Going · 1 Checked in').first().waitFor();
  await adm.p.goto(`${B}/admin/visitors`);
  await adm.p.getByText('Ramesh Kumar').waitFor();
  console.log('admin meetings & visitors OK');

  // 5. Mobile 390px check
  const mob = await signIn('9876500011', { width: 390, height: 844 });
  for (const [n, path] of [['meetings-mobile', '/meetings'], ['visitors-mobile', '/visitors']]) {
    await mob.p.goto(`${B}${path}`); await mob.p.waitForLoadState('networkidle');
    const sw = await mob.p.evaluate(() => document.documentElement.scrollWidth);
    ok(sw <= 390, `${n} horizontal scroll ${sw}`);
    await mob.p.screenshot({ path: `${out}/${n}.png`, fullPage: true });
  }
  console.log('mobile OK', [...adm.errs, ...u1.errs, ...u2.errs, ...mob.errs].length ? 'ERRORS: ' + [...adm.errs, ...u1.errs, ...u2.errs, ...mob.errs].join(' | ') : 'no page errors');

  await b.close(); await db.$disconnect();
})().catch(async e => {
  console.error('FAIL', e.message.split('\n')[0]);
  try { await global.__p?.screenshot({ path: (process.argv[2] || '.') + '/FAIL-meet.png', fullPage: true }); } catch {}
  process.exit(1);
});
