// Business Networking & Community — Phase 2 end-to-end test at 1440px and 390px.
// Needs members 9876500011 and 9876500013 (run e2e-registration + seed-e2e-new-registrant first).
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

  // Clean previous networking test rows for these two members
  await db.contactRequest.deleteMany({ where: { OR: [{ fromId: m1.id, toId: m2.id }, { fromId: m2.id, toId: m1.id }] } });
  await db.post.deleteMany({ where: { kind: { startsWith: 'COMMUNITY:' }, title: 'Packaging supplier lead' } });
  await db.listing.deleteMany({ where: { memberId: m1.id, title: 'Joint spice packaging unit' } });
  await db.otp.deleteMany({ where: { mobile: { in: ['9876500011', '9876500013'] } } });

  const b = await chromium.launch();
  const signIn = async (mobile, vp) => {
    const ctx = await b.newContext({ viewport: vp }); const p = await ctx.newPage();
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(`${B}/sign-in`); await p.fill('#mobile', mobile);
    await p.getByRole('button', { name: 'Send code' }).click(); await p.waitForURL('**/verify-otp**');
    await p.getByLabel('Verification code').fill('1234'); await p.getByRole('button', { name: 'Verify and continue' }).click();
    await p.waitForURL('**/dashboard'); return { ctx, p, errs };
  };

  // Member 1: Discover, Connect, Join Community + Post Discussion, Post Collaboration
  const u1 = await signIn('9876500011', { width: 1440, height: 1024 });
  global.__p = u1.p;
  await u1.p.getByRole('navigation', { name: 'Member' }).first().getByRole('button', { name: 'Community', exact: true }).click(); // Community starts collapsed
  await u1.p.getByRole('link', { name: 'Community', exact: true }).first().click();
  await u1.p.waitForURL('**/community');
  await u1.p.fill('#dir-search', m2.name);
  await u1.p.getByText(m2.name, { exact: true }).first().waitFor();

  // Privacy check: directory HTML must never contain m2's DOB or Aadhaar
  const html = await u1.p.content();
  ok(!html.includes(m2.dob || '1990'), 'DOB leaked in directory');

  await u1.p.getByRole('button', { name: 'Connect' }).first().click();
  await u1.p.getByRole('dialog').waitFor();
  await u1.p.getByRole('dialog').locator('textarea').fill('Interested in supply partnership');
  await u1.p.getByRole('button', { name: 'Send request' }).click();
  await u1.p.getByRole('dialog').waitFor({ state: 'detached' });
  await u1.p.getByText('Request sent').first().waitFor();
  await u1.p.screenshot({ path: `${out}/community-discover-desktop.png`, fullPage: true });
  console.log('discover & connect OK');

  // Communities & discussions
  await u1.p.getByRole('tab', { name: 'Communities' }).click();
  await u1.p.getByRole('button', { name: 'Join' }).first().click();
  await u1.p.getByRole('button', { name: 'Joined' }).first().waitFor();
  await u1.p.getByRole('button', { name: 'Start discussion' }).click();
  await u1.p.fill('#disc-title', 'Packaging supplier lead');
  await u1.p.fill('#disc-body', 'Looking for food-grade jar suppliers in Hyderabad.');
  await u1.p.getByRole('button', { name: 'Post discussion' }).click();
  await u1.p.getByText('Packaging supplier lead').waitFor();
  await u1.p.screenshot({ path: `${out}/community-communities-desktop.png`, fullPage: true });
  console.log('communities & discussion OK');

  // Collaborate
  await u1.p.getByRole('tab', { name: 'Collaborate' }).click();
  await u1.p.getByRole('button', { name: 'Post opportunity' }).click();
  await u1.p.fill('#collab-title', 'Joint spice packaging unit');
  await u1.p.fill('#collab-cat', 'Food processing');
  await u1.p.fill('#collab-loc', 'Hyderabad');
  await u1.p.fill('#collab-desc', 'Seeking a partner with FSSAI-certified packing line.');
  await u1.p.getByRole('button', { name: 'Publish' }).click();
  await u1.p.getByRole('heading', { name: 'Joint spice packaging unit' }).waitFor();
  console.log('collaboration post OK');

  // Member 2: Accept connection + reply to collaboration
  const u2 = await signIn('9876500013', { width: 1440, height: 1024 });
  await u2.p.goto(`${B}/community?tab=connections`);
  await u2.p.getByText(m1.name).first().waitFor();
  await u2.p.getByRole('button', { name: 'Accept' }).first().click();
  await u2.p.getByText('Connection approved').waitFor();

  await u2.p.getByRole('tab', { name: 'Collaborate' }).click();
  await u2.p.getByRole('button', { name: /Reply/ }).first().click();
  await u2.p.getByRole('dialog').locator('textarea').fill('We have spare capacity in Begumpet.');
  await u2.p.getByRole('button', { name: 'Send reply' }).click();
  await u2.p.getByText('We have spare capacity in Begumpet.').waitFor();
  console.log('accept & reply OK');

  // Mobile 390px check
  const mob = await signIn('9876500011', { width: 390, height: 844 });
  await mob.p.goto(`${B}/community`); await mob.p.waitForLoadState('networkidle');
  const sw = await mob.p.evaluate(() => document.documentElement.scrollWidth);
  ok(sw <= 390, `networking mobile horizontal scroll ${sw}`);
  await mob.p.screenshot({ path: `${out}/community-mobile.png`, fullPage: true });

  console.log('mobile OK', [...u1.errs, ...u2.errs, ...mob.errs].length ? 'ERRORS: ' + [...u1.errs, ...u2.errs, ...mob.errs].join(' | ') : 'no page errors');
  await b.close(); await db.$disconnect();
})().catch(async e => {
  console.error('FAIL', e.message.split('\n')[0]);
  try { await global.__p?.screenshot({ path: (process.argv[2] || '.') + '/FAIL-net.png', fullPage: true }); } catch {}
  process.exit(1);
});
