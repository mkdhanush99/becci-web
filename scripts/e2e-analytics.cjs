// Analytics end to end: chart totals match the database for each period, previous-period comparison,
// keyboard tooltip, data table, funnel, chapters table, small-group folding, CSV export (audited),
// signed-out access refused, phone layout. Needs admin 9999999999 and a server started with ALLOW_TEST_OTP=true.
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const B = 'http://localhost:3000';
const ok = (c, m) => { if (!c) throw new Error(m); };
const IST = 5.5 * 36e5;

(async () => {
  if (process.env.APP_ENV === 'production') throw new Error('refusing to run against production');
  const out = process.argv[2] || '.';
  const db = new PrismaClient();
  await db.otp.deleteMany({ where: { mobile: '9999999999' } });
  const since = new Date();
  // Start of the 30-day window: Indian midnight 29 days ago.
  const t = new Date(Date.now() + IST);
  const today = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()) - IST);
  const from30 = new Date(today.getTime() - 29 * 864e5);
  const memberIds = (await db.member.findMany({ where: { role: 'member' }, select: { id: true } })).map((m) => m.id);
  const expect = {
    messages: await db.message.count({ where: { createdAt: { gte: from30 } } }),
    applications: await db.member.count({ where: { role: 'member', createdAt: { gte: from30 } } }),
    oneToOnes: await db.meeting.count({ where: { status: 'completed', completedAt: { gte: from30 } } }),
    referrals: await db.referral.count({ where: { createdAt: { gte: from30 } } }),
    signins: new Set((await db.session.findMany({ where: { createdAt: { gte: from30 }, memberId: { in: memberIds } }, select: { memberId: true, createdAt: true } }))
      .map((s) => `${new Date(s.createdAt.getTime() + IST).toISOString().slice(0, 10)}:${s.memberId}`)).size,
  };

  const b = await chromium.launch();
  const errs = [];
  try {
    // Signed out: no CSV.
    const anon = await (await b.newContext()).request.get(`${B}/admin/analytics/export?p=30d`, { maxRedirects: 0 });
    ok(anon.status() >= 300 && anon.status() < 400 && !(anon.headers()['content-type'] || '').includes('csv'), 'export served without sign-in');

    const ctx = await b.newContext({ viewport: { width: 1440, height: 1100 }, acceptDownloads: true });
    const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(`${B}/sign-in`); await p.waitForLoadState('networkidle'); await p.fill('#mobile', '9999999999');
    await p.getByRole('button', { name: 'Send code' }).click(); await p.waitForURL('**/verify-otp**');
    await p.getByLabel('Verification code').fill('1234'); await p.getByRole('button', { name: 'Verify and continue' }).click();
    await p.waitForURL('**/admin/sign-in'); await p.fill('#totp', '000000'); await p.getByRole('button', { name: 'Verify and sign in' }).click(); await p.waitForURL('**/admin');

    await p.getByRole('link', { name: 'Analytics' }).click();
    await p.waitForURL('**/admin/analytics');
    const total = async (title) => Number(await p.locator(`[data-chart="${title}"] [data-total]`).getAttribute('data-total'));
    ok((await total('Direct messages sent')) === expect.messages, `messages ${await total('Direct messages sent')} != ${expect.messages}`);
    ok((await total('New applications')) === expect.applications, 'applications mismatch');
    ok((await total('1:1 meetings held')) === expect.oneToOnes, 'one-to-ones mismatch');
    ok((await total('Referrals passed')) === expect.referrals, 'referrals mismatch');
    ok((await total('Members who signed in')) === expect.signins, `signins ${await total('Members who signed in')} != ${expect.signins}`);
    ok((await p.locator('[data-chart="Direct messages sent"] svg path').count()) <= 30, 'too many bars');
    ok(await p.locator('[data-chart="Direct messages sent"] [data-delta], [data-chart="Direct messages sent"] figcaption span.t-caption').count(), 'no comparison shown');
    console.log('30-day totals match database OK');

    // Keyboard tooltip on the messages chart: last bar = today.
    const svg = p.locator('[data-chart="Direct messages sent"] svg');
    await svg.focus(); await p.keyboard.press('ArrowLeft');
    const tip = p.locator('[data-chart="Direct messages sent"] [role=status]');
    await tip.waitFor();
    const todayLabel = new Date().toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short' });
    ok((await tip.innerText()).startsWith(todayLabel), `tooltip not on today: ${await tip.innerText()}`);
    await p.keyboard.press('Escape'); await tip.waitFor({ state: 'detached' });
    // Data table.
    await p.locator('[data-chart="Direct messages sent"] summary').click();
    ok((await p.locator('[data-chart="Direct messages sent"] tbody tr').count()) === 30, 'data table not 30 rows');
    console.log('tooltip + data table OK');

    // Chapters and members sections.
    const ch = await db.chapter.findFirst({ where: { status: { not: 'closed' } }, orderBy: { id: 'desc' } });
    if (ch) await p.locator(`[data-chapter-row="${ch.name}"]`).waitFor();
    const live = await db.member.count({ where: { role: 'member', status: { in: ['ACTIVE', 'APPROVED'] } } });
    await p.getByText(`${live} active members today.`).waitFor();
    const bars = await p.locator('[data-chart="Members by district"] [data-bar]').evaluateAll((els) => els.map((e) => e.getAttribute('data-bar')));
    for (const label of bars) {
      if (label.startsWith('Other')) continue;
      // The value span also holds the share ("12 34%"): read only its own first text node.
    const n = Number((await p.locator(`[data-chart="Members by district"] [data-bar="${label}"] .tabular-nums`).first().evaluate((el) => el.firstChild?.textContent ?? '')).trim().replace(/,/g, ''));
      ok(n >= 3, `small district group shown: ${label} ${n}`);
    }
    const funnel = await p.locator('[data-chart="Application funnel"] [data-bar]').count();
    ok(expect.applications === 0 || funnel === 3, 'funnel missing');
    await p.screenshot({ path: `${out}/analytics-desktop.png`, fullPage: false });
    console.log('chapters + members + funnel OK');

    // 90 days (weekly) and 12 months (monthly).
    await p.getByRole('link', { name: 'Last 90 days' }).click(); await p.waitForURL('**p=90d');
    ok((await p.locator('[data-chart="Direct messages sent"] tbody tr').count()) === 13, '90d not 13 weeks');
    await p.getByRole('link', { name: 'Last 12 months' }).click(); await p.waitForURL('**p=12m');
    ok((await p.locator('[data-chart="Direct messages sent"] tbody tr').count()) === 12, '12m not 12 months');
    const yearMsgs = await total('Direct messages sent');
    ok(yearMsgs >= expect.messages, 'year total smaller than 30 days');
    console.log('periods OK');

    // CSV export.
    const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('link', { name: 'Download CSV' }).click()]);
    ok(dl.suggestedFilename() === 'becci-analytics-12m.csv', 'csv filename');
    const csv = require('fs').readFileSync(await dl.path(), 'utf8').trim().split('\n');
    ok(csv[0].startsWith('Period starting (IST),New applications,Members approved') && csv[0].includes('Business closed (INR)'), 'csv header');
    ok(csv.length === 13, `csv rows ${csv.length}`);
    const msgCol = csv[0].split(',').indexOf('Direct messages sent');
    ok(csv.slice(1).reduce((n, r) => n + Number(r.split(',')[msgCol]), 0) === yearMsgs, 'csv does not match chart');
    ok(await db.auditLog.findFirst({ where: { action: 'analytics.export', at: { gte: since } } }), 'export not audited');
    console.log('csv export OK');

    // Phone width.
    const ph = await (await b.newContext({ viewport: { width: 390, height: 844 }, storageState: await ctx.storageState() })).newPage();
    ph.on('pageerror', (e) => errs.push(e.message));
    await ph.goto(`${B}/admin/analytics`);
    await ph.locator('[data-chart="Direct messages sent"]').waitFor();
    ok(await ph.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'horizontal page scroll on phone');
    await ph.screenshot({ path: `${out}/analytics-mobile.png` });
    ok(errs.length === 0, `page errors: ${errs.join(' | ')}`);
    console.log('mobile OK');
    console.log('ANALYTICS PASS');
  } catch (e) {
    console.log('FAIL', e.message);
    process.exitCode = 1;
  } finally {
    await b.close();
    await db.$disconnect();
  }
})();
