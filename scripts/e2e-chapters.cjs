// Chapters end to end: admin creates State/District chapters and appoints a president; a member joins an open
// chapter and asks to join an approval chapter; the president answers and posts an announcement; members-only
// content, home chapter, 3-chapter limit, leave, admin role change and removal, chapter meeting on the calendar,
// audit, privacy (no contact details), phone layout.
// Needs members 9876500011 / 9876500013, admin 9999999999 and a server started with ALLOW_TEST_OTP=true.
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
  ok(m1 && m2, 'missing test members');
  const old = await db.chapter.findMany({ where: { name: { startsWith: 'E2E ' }, NOT: { slug: { startsWith: 'e2e-fixture' } } } });
  const oldEv = await db.event.findMany({ where: { chapterId: { in: old.map((c) => c.id) } } });
  await db.post.deleteMany({ where: { kind: 'EVENT_RSVP', title: { in: oldEv.map((e) => `event:${e.id}`) } } });
  await db.event.deleteMany({ where: { id: { in: oldEv.map((e) => e.id) } } });
  await db.chapter.deleteMany({ where: { id: { in: old.map((c) => c.id) } } });
  await db.chapterMember.deleteMany({ where: { memberId: { in: [m1.id, m2.id] } } });
  await db.otp.deleteMany({ where: { mobile: { in: [m1.mobile, m2.mobile, '9999999999'] } } });
  const since = new Date();

  const b = await chromium.launch();
  const errs = [];
  const signIn = async (mobile, vp, admin = false) => {
    const ctx = await b.newContext({ viewport: vp }); const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(`${B}/sign-in`); await p.waitForLoadState('networkidle'); await p.fill('#mobile', mobile);
    await p.getByRole('button', { name: 'Send code' }).click(); await p.waitForURL('**/verify-otp**');
    await p.getByLabel('Verification code').fill('1234'); await p.getByRole('button', { name: 'Verify and continue' }).click();
    if (admin) { await p.waitForURL('**/admin/sign-in'); await p.fill('#totp', '000000'); await p.getByRole('button', { name: 'Verify and sign in' }).click(); await p.waitForURL('**/admin'); }
    else await p.waitForURL('**/dashboard');
    return { ctx, p };
  };
  const dlg = (p) => p.locator('[role=dialog],[role=alertdialog]');
  try {
    // 1. Admin creates a State chapter (open) and a District chapter (approval) under it.
    const adm = await signIn('9999999999', { width: 1440, height: 1024 }, true);
    await adm.p.goto(`${B}/admin/chapters`);
    await adm.p.getByRole('button', { name: 'Create chapter' }).click();
    await adm.p.getByText('Enter the chapter name (at least 4 characters).').waitFor();
    await adm.p.fill('#c-name', 'E2E Telangana Chapter');
    await adm.p.selectOption('#c-level', 'state');
    await adm.p.selectOption('#c-join', 'open');
    await adm.p.fill('#c-desc', 'All BECCI members across Telangana.');
    await adm.p.getByRole('button', { name: 'Create chapter' }).click();
    await adm.p.waitForURL(/admin\/chapters\/\d+/);
    await adm.p.getByText('Chapter created').waitFor();
    const tg = await db.chapter.findFirst({ where: { name: 'E2E Telangana Chapter' } });
    ok(tg && tg.level === 'state' && tg.joinMode === 'open' && tg.slug === 'e2e-telangana-chapter', 'state chapter wrong');

    await adm.p.goto(`${B}/admin/chapters`);
    await adm.p.fill('#c-name', 'E2E Hyderabad Chapter');
    await adm.p.selectOption('#c-level', 'district');
    await adm.p.getByRole('button', { name: 'Create chapter' }).click();
    await adm.p.getByText('Choose the district.').waitFor();
    ok((await adm.p.inputValue('#c-name')) === 'E2E Hyderabad Chapter', 'typed name lost on error');
    ok((await adm.p.inputValue('#c-level')) === 'district', 'level reset after error');
    await adm.p.selectOption('#c-district', 'Hyderabad');
    await adm.p.selectOption('#c-parent', String(tg.id));
    await adm.p.fill('#c-rhythm', 'every second Saturday, 10 am');
    await adm.p.fill('#c-venue', 'Begumpet Chamber Hall');
    await adm.p.getByRole('button', { name: 'Create chapter' }).click();
    await adm.p.waitForURL(/admin\/chapters\/\d+/);
    const hyd = await db.chapter.findFirst({ where: { name: 'E2E Hyderabad Chapter' } });
    ok(hyd && hyd.parentId === tg.id && hyd.district === 'Hyderabad' && hyd.joinMode === 'approval', 'district chapter wrong');

    // 2. Appoint Lakshmi as President by mobile number.
    await adm.p.fill('#c-who', '12345');
    await adm.p.getByRole('button', { name: 'Add to chapter' }).click();
    await adm.p.getByText('No active member with that member number or mobile.').waitFor();
    await adm.p.fill('#c-who', m1.mobile);
    await adm.p.selectOption('#c-role', 'president');
    await adm.p.getByRole('button', { name: 'Add to chapter' }).click();
    await adm.p.getByText('Lakshmi Murthy added').waitFor();
    ok((await db.chapterMember.findFirst({ where: { chapterId: hyd.id, memberId: m1.id } }))?.role === 'president', 'president not set');
    ok(await db.notification.findFirst({ where: { memberId: m1.id, title: 'You are now President of E2E Hyderabad Chapter' } }), 'president not notified');

    // 3. Schedule a chapter meeting (chapter preselected from the chapter page).
    await adm.p.getByRole('link', { name: 'Schedule a meeting' }).click();
    await adm.p.waitForURL(`**/admin/meetings?chapter=${hyd.id}`);
    ok((await adm.p.inputValue('#ev-chapter')) === String(hyd.id), 'chapter not preselected');
    const soon = new Date(Date.now() + 5.5 * 36e5 + 3 * 864e5).toISOString().slice(0, 16);
    await adm.p.fill('input[name="title"]', 'E2E Hyderabad December meet');
    await adm.p.fill('input[name="date"]', soon);
    await adm.p.fill('input[name="location"]', 'Begumpet Chamber Hall');
    await adm.p.getByRole('button', { name: 'Create event' }).click();
    await adm.p.waitForURL(/admin\/meetings\/\d+/);
    const ev = await db.event.findFirst({ where: { title: 'E2E Hyderabad December meet' } });
    ok(ev && ev.chapterId === hyd.id, 'event not linked to chapter');
    console.log('admin create + appoint + meeting OK');

    // 4. Priya (phone) finds chapters; joins the open State chapter, asks to join the District chapter.
    const pr = await signIn(m2.mobile, { width: 390, height: 844 });
    await pr.p.goto(`${B}/chapters`);
    const tgCard = pr.p.locator('[data-chapter="E2E Telangana Chapter"]');
    await tgCard.getByText('Near you').waitFor();
    await tgCard.getByRole('button', { name: 'Join chapter' }).click();
    await dlg(pr.p).getByRole('button', { name: 'Join', exact: true }).click();
    await pr.p.getByText('You joined E2E Telangana Chapter').waitFor();
    await tgCard.getByText('Home chapter').waitFor();
    // Non-member view of the District chapter: no members, announcements or venue.
    await pr.p.goto(`${B}/chapters/${hyd.slug}`);
    await pr.p.getByText('Join to see who\'s in the chapter.').waitFor();
    await pr.p.getByText('Announcements are for chapter members.').waitFor();
    ok(!(await pr.p.getByText('Begumpet Chamber Hall').count()), 'venue shown to non-member');
    await pr.p.getByText('Lakshmi Murthy').first().waitFor(); // office-bearer is public within the portal
    ok(!(await pr.p.content()).includes(m1.mobile), 'mobile number exposed');
    await pr.p.getByRole('button', { name: 'Ask to join' }).click();
    await pr.p.locator('#ch-msg').click();
    await pr.p.keyboard.type('I run a packaging unit and can attend monthly.', { delay: 10 });
    ok((await pr.p.inputValue('#ch-msg')) === 'I run a packaging unit and can attend monthly.', 'typing lost characters');
    await dlg(pr.p).getByRole('button', { name: 'Send request' }).click();
    await pr.p.getByText('Request sent to the office-bearers').waitFor();
    await pr.p.getByText('Request sent', { exact: true }).waitFor();
    ok(await db.notification.findFirst({ where: { memberId: m1.id, title: 'Priya Rao asked to join E2E Hyderabad Chapter' } }), 'president not told of request');
    console.log('join open + request OK');

    // 5. Lakshmi (president) declines without reason (refused), then approves; posts a pinned announcement.
    const lk = await signIn(m1.mobile, { width: 1440, height: 1000 });
    await lk.p.goto(`${B}/chapters/${hyd.slug}`);
    const req = lk.p.locator('[data-request="Priya Rao"]');
    await req.getByText('“I run a packaging unit and can attend monthly.”').waitFor();
    await req.getByRole('button', { name: 'Decline' }).click();
    await dlg(lk.p).getByRole('button', { name: 'Decline' }).click();
    await dlg(lk.p).getByText('Give a short reason so the member knows why.').waitFor();
    await dlg(lk.p).getByRole('button', { name: 'Go back' }).click();
    await req.getByRole('button', { name: 'Approve' }).click();
    await lk.p.getByText('Priya Rao added to the chapter').waitFor();
    ok((await db.chapterMember.findFirst({ where: { chapterId: hyd.id, memberId: m2.id } })).status === 'active', 'not approved');
    ok(await db.notification.findFirst({ where: { memberId: m2.id, title: 'Welcome to E2E Hyderabad Chapter' } }), 'member not welcomed');
    await lk.p.getByRole('button', { name: 'Post' }).click();
    await lk.p.fill('#ch-title', 'Bring your referral slips');
    await lk.p.locator('#ch-body').click();
    await lk.p.keyboard.type('Please bring two referral slips to the December meet.', { delay: 8 });
    await lk.p.getByText('Pin to the top').click();
    await dlg(lk.p).getByRole('button', { name: 'Post' }).click();
    await lk.p.getByText('Posted. 1 member notified.').waitFor();
    await lk.p.getByText('Please bring two referral slips to the December meet.').waitFor();
    await lk.p.screenshot({ path: `${out}/chapter-desktop.png` });
    console.log('approve + announcement OK');

    // 6. Priya now sees members, the announcement, the meeting and the venue; makes it her home chapter.
    await pr.p.reload();
    await pr.p.getByText('Bring your referral slips').waitFor();
    await pr.p.locator('[data-member="Lakshmi Murthy"]').waitFor();
    await pr.p.getByText('Begumpet Chamber Hall').first().waitFor();
    await pr.p.getByText('E2E Hyderabad December meet').waitFor();
    ok(await db.notification.findFirst({ where: { memberId: m2.id, title: 'E2E Hyderabad Chapter: Bring your referral slips' } }), 'announcement not notified');
    ok(!(await pr.p.getByRole('button', { name: 'Post' }).count()), 'non-officer can post');
    await pr.p.getByRole('button', { name: 'Make home chapter' }).click();
    await pr.p.getByText('E2E Hyderabad Chapter is now your home chapter').waitFor();
    const homes = await db.chapterMember.findMany({ where: { memberId: m2.id, home: true } });
    ok(homes.length === 1 && homes[0].chapterId === hyd.id, 'home chapter wrong');
    ok(await pr.p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'horizontal scroll on chapter page');
    await pr.p.screenshot({ path: `${out}/chapter-mobile.png`, fullPage: true });
    console.log('member view + home OK');

    // 7. Chapter meeting shows on Priya's calendar as her chapter.
    await pr.p.goto(`${B}/meetings?tab=calendar`);
    await pr.p.getByText('Your chapter · E2E Hyderabad Chapter').waitFor();
    console.log('calendar OK');

    // 8. Three-chapter limit, then leave.
    const w = await db.chapter.create({ data: { slug: 'e2e-warangal', name: 'E2E Warangal Chapter', level: 'district', state: 'Telangana', district: 'Warangal', joinMode: 'open' } });
    await db.chapter.create({ data: { slug: 'e2e-karimnagar', name: 'E2E Karimnagar Chapter', level: 'district', state: 'Telangana', district: 'Karimnagar', joinMode: 'open' } });
    await pr.p.goto(`${B}/chapters`);
    await pr.p.locator('[data-chapter="E2E Warangal Chapter"]').getByRole('button', { name: 'Join chapter' }).click();
    await dlg(pr.p).getByRole('button', { name: 'Join', exact: true }).click();
    await pr.p.getByText('You joined E2E Warangal Chapter').waitFor();
    ok(await pr.p.locator('[data-chapter="E2E Karimnagar Chapter"]').getByRole('button', { name: 'Join chapter' }).isDisabled(), 'limit not enforced in UI');
    ok(await pr.p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'horizontal scroll on directory');
    await pr.p.screenshot({ path: `${out}/chapters-mobile.png` });
    await pr.p.goto(`${B}/chapters/${w.slug}`);
    await pr.p.getByRole('button', { name: 'Leave' }).click();
    await dlg(pr.p).getByRole('button', { name: 'Leave chapter' }).click();
    await pr.p.getByText('You left E2E Warangal Chapter').waitFor();
    console.log('limit + leave OK');

    // 9. Admin makes Priya Secretary of Hyderabad, then removes her from Telangana (reason required).
    await adm.p.goto(`${B}/admin/chapters/${hyd.id}`);
    await adm.p.locator('[data-admin-member="Priya Rao"] select').selectOption('secretary');
    await adm.p.waitForFunction(async () => true);
    for (let i = 0; i < 20 && (await db.chapterMember.findFirst({ where: { chapterId: hyd.id, memberId: m2.id } })).role !== 'secretary'; i++) await new Promise((r) => setTimeout(r, 200));
    ok((await db.chapterMember.findFirst({ where: { chapterId: hyd.id, memberId: m2.id } })).role === 'secretary', 'role not changed');
    await adm.p.goto(`${B}/admin/chapters/${tg.id}`);
    await adm.p.locator('[data-admin-member="Priya Rao"]').getByRole('button', { name: 'Remove' }).click();
    await dlg(adm.p).getByRole('button', { name: 'Remove' }).click();
    await dlg(adm.p).getByText('Give a reason (at least 5 characters).', { exact: false }).waitFor();
    await adm.p.fill('#c-reason', 'Duplicate membership test');
    await dlg(adm.p).getByRole('button', { name: 'Remove' }).click();
    await adm.p.locator('[data-admin-member="Priya Rao"]').waitFor({ state: 'detached' });
    await pr.p.goto(`${B}/chapters/${tg.slug}`);
    await pr.p.getByText("You were removed from this chapter.", { exact: false }).waitFor();
    // As Secretary she can now post in Hyderabad.
    await pr.p.goto(`${B}/chapters/${hyd.slug}`);
    await pr.p.getByRole('button', { name: 'Post' }).waitFor();
    console.log('admin role + remove OK');

    // 10. Audit trail.
    for (const act of ['chapter.create', 'chapter.add_member', 'chapter.join', 'chapter.join_request', 'chapter.approve', 'chapter.post', 'chapter.home', 'chapter.leave', 'chapter.role', 'chapter.remove_member'])
      ok(await db.auditLog.findFirst({ where: { action: act, at: { gte: since } } }), `missing audit ${act}`);
    ok(errs.length === 0, `page errors: ${errs.join(' | ')}`);
    console.log('audit OK');
    console.log('CHAPTERS PASS');
  } catch (e) {
    console.log('FAIL', e.message);
    process.exitCode = 1;
  } finally {
    await b.close();
    await db.$disconnect();
  }
})();
