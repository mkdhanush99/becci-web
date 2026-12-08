// Global search + grouped navigation. Members 9876500013 (ACTIVE) and 9876500011 (SUBMITTED, no invoicing).
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const B = 'http://localhost:3000';
const ok = (c, m) => { if (!c) throw new Error(m); };
(async () => {
  const out = process.argv[2] || '.';
  const db = new PrismaClient();
  const DIR = ['ACTIVE', 'APPROVED', 'SUBMITTED', 'UNDER_VERIFICATION', 'RECOMMENDED'];
  const priya = await db.member.findFirst({ where: { mobile: '9876500013' } });
  const visible = await db.member.findFirst({ where: { role: 'member', status: { in: DIR }, id: { not: priya.id }, name: { not: '' } }, orderBy: { createdAt: 'asc' } });
  const hidden = await db.member.findFirst({ where: { role: 'member', status: { notIn: DIR }, name: { not: '' } } });
  const ev = await db.event.findFirst({ where: { cancelledAt: null } });
  const b = await chromium.launch();
  const signIn = async (p, mobile) => {
    await p.goto(`${B}/sign-in`); await p.fill('#mobile', mobile);
    await p.getByRole('button', { name: 'Send code' }).click(); await p.waitForURL('**/verify-otp**');
    await p.getByLabel('Verification code').fill('1234'); await p.getByRole('button', { name: 'Verify and continue' }).click();
    await p.waitForURL('**/dashboard');
  };
  const api = async (p, q) => { const r = await p.request.get(`${B}/api/search?q=${encodeURIComponent(q)}`); ok(r.ok(), `search ${q} ${r.status()}`); return r.json(); };

  // Signed out: refused.
  const anon = await (await b.newContext()).request.get(`${B}/api/search?q=ab`);
  ok(anon.status() === 401, 'anonymous search not refused');

  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } }); const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await signIn(p, '9876500013');

  // Too-short queries return nothing.
  ok((await api(p, 'a')).hits.length === 0, 'one-letter query returned hits');

  // Directory member is found; no contact details leak.
  const term = visible.name.split(' ')[0].slice(0, 12);
  const r1 = await api(p, term);
  ok(r1.hits.some(h => h.group === 'members' && h.id === visible.id), `visible member ${visible.name} not found`);
  const raw = JSON.stringify(r1);
  ok(!/"(mobile|email|data)"/.test(raw), 'search response carries contact fields');
  if (visible.mobile) ok(!raw.includes(visible.mobile), 'mobile number leaked');
  ok(!r1.hits.some(h => h.id === priya.id), 'search returned the signed-in member');

  // A member outside the directory statuses never appears.
  if (hidden) { const r2 = await api(p, hidden.name.slice(0, 20)); ok(!r2.hits.some(h => h.group === 'members' && h.id === hidden.id), `hidden member ${hidden.status} exposed`); }

  // Events by title.
  if (ev) { const r3 = await api(p, ev.title.slice(0, 20)); ok(r3.hits.some(h => h.group === 'events' && h.id === String(ev.id)), 'event not found'); }

  // Opportunities: never the illustrative samples.
  const r4 = await api(p, 'Sample'); ok(!r4.hits.some(h => h.id.startsWith('sample:')), 'sample opportunity in search');

  // UI: Ctrl+K opens the dialog, results are grouped, Enter navigates.
  await p.keyboard.press('Control+k');
  const dlg = p.getByRole('dialog', { name: 'Search the member portal' }); await dlg.waitFor();
  await dlg.getByRole('combobox', { name: 'Search' }).fill(term);
  await dlg.getByRole('group', { name: 'Members' }).waitFor();
  await p.screenshot({ path: `${out}/search-desktop.png` });
  await p.keyboard.press('Enter');
  await p.waitForURL(u => !u.pathname.startsWith('/dashboard'));
  console.log('enter →', new URL(p.url()).pathname + new URL(p.url()).search);

  // Grouped navigation: sections present, filter narrows, Events active on the calendar tab only.
  await p.goto(`${B}/dashboard`);
  const nav = p.getByRole('navigation', { name: 'Member' }).first();
  for (const s of ['Workspace', 'Inbox', 'Grow your business', 'Manage your business', 'BECCI identity', 'Account', 'Explore'])
    await nav.getByRole('button', { name: s }).waitFor();
  await p.getByRole('searchbox', { name: 'Find a section in the menu' }).fill('invo');
  ok(await nav.getByRole('link').count() === 1, 'nav filter did not narrow to Invoices');
  await p.getByRole('searchbox', { name: 'Find a section in the menu' }).fill('');
  await p.goto(`${B}/meetings?tab=calendar`);
  ok(await nav.getByRole('link', { name: 'Events', exact: true }).getAttribute('aria-current') === 'page', 'Events not active on calendar');
  ok(await nav.getByRole('link', { name: 'Meetings', exact: true }).getAttribute('aria-current') !== 'page', 'Meetings wrongly active');
  await p.goto(`${B}/meetings`);
  ok(await nav.getByRole('link', { name: 'Meetings', exact: true }).getAttribute('aria-current') === 'page', 'Meetings not active');
  await p.goto(`${B}/profile/card`);
  ok(await nav.getByRole('link', { name: 'Membership', exact: true }).getAttribute('aria-current') === 'page', 'Membership not active');
  ok(await nav.getByRole('link', { name: 'Profile', exact: true }).getAttribute('aria-current') !== 'page', 'Profile wrongly active');
  await p.goto(`${B}/profile?tab=profile`);
  ok(await nav.getByRole('link', { name: 'Profile', exact: true }).getAttribute('aria-current') === 'page', 'Profile not active on its tab');
  await p.goto(`${B}/profile?tab=account`);
  ok(await nav.getByRole('link', { name: 'Settings', exact: true }).getAttribute('aria-current') === 'page', 'Settings not active on Account & privacy');

  // Collapse preference is remembered across reloads.
  await p.goto(`${B}/dashboard`);
  await nav.getByRole('button', { name: 'Inbox' }).click();
  ok(await nav.getByRole('link', { name: 'Enquiries' }).count() === 0, 'group did not collapse');
  await p.reload();
  await nav.getByRole('button', { name: 'Inbox' }).waitFor();
  ok(await nav.getByRole('link', { name: 'Enquiries' }).count() === 0, 'collapse not remembered');
  await nav.getByRole('button', { name: 'Inbox' }).click();
  ok(!(await p.evaluate(() => Object.keys(localStorage).join(' '))).match(/token|otp|session/i), 'sensitive key in localStorage');
  await ctx.close();

  // SUBMITTED member: no invoice results at all.
  const c2 = await b.newContext({ viewport: { width: 390, height: 844 } }); const m = await c2.newPage();
  await signIn(m, '9876500011');
  const r5 = await api(m, 'INV'); ok(!r5.hits.some(h => h.group === 'invoices'), 'invoices shown to member without invoicing');
  await m.getByRole('button', { name: 'Search' }).click();
  const d2 = m.getByRole('dialog', { name: 'Search the member portal' }); await d2.waitFor();
  await d2.getByRole('combobox').fill(term); await d2.getByRole('listbox').waitFor();
  await m.screenshot({ path: `${out}/search-mobile.png` });
  await c2.close();
  await b.close(); await db.$disconnect();
  console.log('search + nav OK', errs.length ? 'ERRORS: ' + errs.join(' | ') : 'no page errors');
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
