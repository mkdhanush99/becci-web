// Monitoring end to end: public health check, cron secret, job runs, browser error reporting (scrubbed),
// incident open → email → resolve, run checks now + mark resolved (audited), role gating, phone layout.
// Needs a server started with ALLOW_TEST_OTP=true CRON_SECRET EMAIL_TRANSPORT=capture EMAIL_CAPTURE_DIR ADMIN_ALERT_EMAILS (default group).
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const fs = require('fs');
const B = 'http://localhost:3000';
const ok = (c, m) => { if (!c) throw new Error(m); };
const CRON = process.env.CRON_SECRET, DIR = process.env.EMAIL_CAPTURE_DIR;
const T0 = Date.now();
const mails = () => (DIR && fs.existsSync(DIR) ? fs.readdirSync(DIR).filter((f) => fs.statSync(`${DIR}/${f}`).mtimeMs >= T0).map((f) => JSON.parse(fs.readFileSync(`${DIR}/${f}`, 'utf8'))) : []);
const waitMail = async (pred, what) => { for (let i = 0; i < 40; i++) { const m = mails().find(pred); if (m) return m; await new Promise((r) => setTimeout(r, 250)); } throw new Error(`no captured email: ${what}`); };

(async () => {
  if (process.env.APP_ENV === 'production') throw new Error('refusing to run against production');
  ok(CRON && DIR, 'set CRON_SECRET and EMAIL_CAPTURE_DIR to match the server');
  const db = new PrismaClient();
  const since = new Date();
  await db.otp.deleteMany({ where: { mobile: '9999999999' } });
  await db.incident.updateMany({ where: { key: 'job:digest', resolvedAt: null }, data: { resolvedAt: new Date() } });
  const b = await chromium.launch();
  const errs = [];
  try {
    // 1. Health: public, minimal.
    const anon = (await b.newContext()).request;
    const h = await anon.get(`${B}/api/health`);
    const hj = await h.json();
    ok(h.status() === 200 && hj.status === 'ok' && Object.keys(hj).sort().join() === 'status,time', `health ${h.status()} ${JSON.stringify(hj)}`);
    ok((h.headers()['cache-control'] || '').includes('no-store'), 'health cacheable');
    console.log('health OK');

    // 2. Cron secret + job run recorded.
    ok((await anon.get(`${B}/api/cron/monitor`)).status() === 403, 'monitor without secret not refused');
    ok((await anon.get(`${B}/api/cron/monitor`, { headers: { authorization: 'Bearer wrong' } })).status() === 403, 'wrong secret accepted');
    const mon = await anon.get(`${B}/api/cron/monitor`, { headers: { authorization: `Bearer ${CRON}` } });
    ok(mon.status() === 200 && typeof (await mon.json()).checks === 'number', `monitor run ${mon.status()}`);
    ok(await db.jobRun.findFirst({ where: { job: 'monitor', ok: true, startedAt: { gte: since } } }), 'monitor JobRun not recorded');
    const ev = await anon.get(`${B}/api/cron/events`, { headers: { authorization: `Bearer ${CRON}` } });
    ok(ev.status() === 200, `events cron ${ev.status()}`);
    ok(await db.jobRun.findFirst({ where: { job: 'events', ok: true, startedAt: { gte: since } } }), 'events JobRun not recorded');
    console.log('cron + job runs OK');

    // 3. Browser error: cross-origin refused; same-origin stored scrubbed.
    ok((await anon.post(`${B}/api/monitoring/client-error`, { data: { message: 'x' }, headers: { origin: 'https://evil.example' } })).status() === 403, 'cross-origin report accepted');
    const pg = await (await b.newContext()).newPage();
    await pg.goto(`${B}/sign-in`); await pg.waitForLoadState('networkidle');
    const tag = `E2E-${Date.now().toString(36)}`;
    await pg.evaluate((tag) => setTimeout(() => { throw new Error(`${tag} failed for 9876500011 lakshmi.test@example.in otp=4821 token=abcDEF123456789012345678`); }), tag);
    let ce = null;
    for (let i = 0; i < 40 && !ce; i++) { ce = await db.errorEvent.findFirst({ where: { source: 'client', message: { contains: tag } } }); if (!ce) await new Promise((r) => setTimeout(r, 250)); }
    ok(ce, 'client error not recorded');
    const stored = `${ce.message} ${ce.sample} ${ce.route}`;
    ok(!/9876500011|lakshmi\.test@example\.in|4821|abcDEF123456789012345678/.test(stored), `unscrubbed: ${stored}`);
    ok(ce.route === '/sign-in', `route ${ce.route}`);
    console.log('client error scrubbed OK');

    // 4. Incident: a failed digest run → monitor opens a critical incident and emails the system group → a good run resolves it.
    await db.jobRun.create({ data: { job: 'digest', startedAt: new Date(), finishedAt: new Date(), ok: false, detail: 'E2E simulated failure' } });
    await anon.get(`${B}/api/cron/monitor`, { headers: { authorization: `Bearer ${CRON}` } });
    const inc = await db.incident.findFirst({ where: { key: 'job:digest', resolvedAt: null } });
    ok(inc && inc.severity === 'critical', 'incident not opened');
    const alert = await waitMail((x) => x.template === 'adminAlert' && x.to === 'ops@example.in' && x.subject.includes('Weekly email digest'), 'incident alert');
    ok(alert.html.includes('/admin/monitoring'), 'alert has no link');
    // Second pass while still failing: no duplicate email.
    await anon.get(`${B}/api/cron/monitor`, { headers: { authorization: `Bearer ${CRON}` } });
    await new Promise((r) => setTimeout(r, 800));
    ok(mails().filter((x) => x.template === 'adminAlert' && x.subject.includes('Weekly email digest') && !x.subject.includes('resolved')).length === 1, 'duplicate incident email');
    ok((await anon.get(`${B}/api/cron/digest`, { headers: { authorization: `Bearer ${CRON}` } })).status() === 200, 'digest cron failed');
    await anon.get(`${B}/api/cron/monitor`, { headers: { authorization: `Bearer ${CRON}` } });
    ok((await db.incident.findUnique({ where: { id: inc.id } })).resolvedAt, 'incident not resolved');
    await waitMail((x) => x.template === 'adminAlert' && x.subject.includes('Weekly email digest') && x.subject.includes('resolved'), 'resolved alert');
    console.log('incident open/alert/resolve OK');

    // 5. Admin page: sign in, see status, run checks, mark resolved.
    const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
    const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(`${B}/sign-in`); await p.waitForLoadState('networkidle'); await p.fill('#mobile', '9999999999');
    await p.getByRole('button', { name: 'Send code' }).click(); await p.waitForURL('**/verify-otp**');
    await p.getByLabel('Verification code').fill('1234'); await p.getByRole('button', { name: 'Verify and continue' }).click();
    await p.waitForURL('**/admin/sign-in'); await p.fill('#totp', '000000'); await p.getByRole('button', { name: 'Verify and sign in' }).click(); await p.waitForURL('**/admin');
    await p.getByRole('link', { name: 'Monitoring' }).click(); await p.waitForURL('**/admin/monitoring');
    for (const k of ['database', 'disk', 'errors', 'email', 'job:events', 'job:digest']) await p.locator(`[data-check="${k}"]`).waitFor();
    ok((await p.locator('[data-check="database"]').getAttribute('data-status')) === 'ok', 'database not ok');
    ok((await p.locator('[data-job="events"]').getAttribute('data-status')) === 'ok', 'events job not ok');
    ok((await p.locator('[data-incident="job:digest"][data-open="0"]').count()) >= 1, 'closed incident not listed');
    const html = await p.content();
    ok(!html.includes(CRON), 'cron secret shown on page');
    ok(html.includes('$CRON_SECRET'), 'cron command not shown');
    ok(!html.includes('9876500011'), 'mobile on monitoring page');
    await p.getByRole('button', { name: 'Run checks now' }).click(); await p.waitForURL('**ran=1');
    ok(await db.auditLog.findFirst({ where: { action: 'monitoring.run', at: { gte: since } } }), 'run not audited');
    const row = p.locator(`[data-error="${ce.id}"]`);
    await row.getByRole('button', { name: 'Mark resolved' }).click(); await p.waitForURL('**resolved=1**');
    ok((await p.locator(`[data-error="${ce.id}"]`).getAttribute('data-resolved')) === '1', 'not shown resolved');
    ok((await db.errorEvent.findUnique({ where: { id: ce.id } })).resolvedAt, 'not resolved in db');
    ok(await db.auditLog.findFirst({ where: { action: 'monitoring.resolve_error', target: `error:${ce.id}`, at: { gte: since } } }), 'resolve not audited');
    await p.screenshot({ path: `${process.argv[2] || '.'}/monitoring-desktop.png` });
    console.log('admin page OK');

    // 6. Role gating: auditor can see, cannot act; moderator is refused.
    const me = await db.member.findUnique({ where: { mobile: '9999999999' } });
    const orig = me.adminRole;
    try {
      await db.member.update({ where: { id: me.id }, data: { adminRole: 'auditor' } });
      await p.goto(`${B}/admin/monitoring`);
      await p.locator('[data-check="database"]').waitFor();
      ok((await p.getByRole('button', { name: 'Run checks now' }).count()) === 0, 'auditor can run checks');
      ok((await p.getByRole('button', { name: 'Mark resolved' }).count()) === 0, 'auditor can resolve');
      await db.member.update({ where: { id: me.id }, data: { adminRole: 'moderator' } });
      await p.goto(`${B}/admin/monitoring`); await p.waitForURL('**/admin?denied=1');
    } finally {
      await db.member.update({ where: { id: me.id }, data: { adminRole: orig } });
    }
    console.log('role gating OK');

    // 7. Phone.
    const ph = await (await b.newContext({ viewport: { width: 390, height: 844 }, storageState: await ctx.storageState() })).newPage();
    ph.on('pageerror', (e) => errs.push(e.message));
    await ph.goto(`${B}/admin/monitoring`); await ph.locator('[data-check="database"]').waitFor();
    ok(await ph.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'horizontal page scroll on phone');
    await ph.screenshot({ path: `${process.argv[2] || '.'}/monitoring-mobile.png`, fullPage: true });
    ok(errs.length === 0, `page errors: ${errs.join(' | ')}`);
    console.log('mobile OK');
    console.log('MONITORING PASS');
  } catch (e) {
    console.log('FAIL', e.message);
    process.exitCode = 1;
  } finally {
    await b.close();
    await db.$disconnect();
  }
})();
