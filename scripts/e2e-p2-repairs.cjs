// E2E for the audit's P2 repairs: directory size, database links, sign-in code abuse, session length, fresh code before a
// mobile or email change, encrypted uploads, script policy, message queue, start-up checks and old portal pages.
// Needs: server on :3000 with test OTP, CSP_SCRIPTS=enforce, EMAIL_TRANSPORT=capture. Creates its own rows and removes
// them. Local / CI databases only.
const { chromium } = require('playwright');
const { createCipheriv, createHash, createHmac, randomBytes } = require('node:crypto');
const { spawn } = require('node:child_process');
const { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, chmodSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { PrismaClient } = require('@prisma/client');
if (process.env.APP_ENV === 'production') throw new Error('Refusing to run against production data');
const B = process.env.E2E_BASE || 'http://localhost:3000';
const db = new PrismaClient();
const M = (n) => `98765081${String(n).padStart(2, '0')}`;
const MINE = { OR: [{ mobile: { startsWith: '98765081' } }, { name: { startsWith: 'P2 Bulk' } }] };
let fails = 0; const ok = (c, m) => { if (c) console.log('  ok  ', m); else { fails++; console.log('  FAIL', m); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const otpHash = (mobile, c) => createHmac('sha256', process.env.OTP_SECRET || 'dev').update(`${mobile}:${c}`).digest('hex');
const encrypt = (t) => { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', Buffer.from(process.env.DATA_ENCRYPTION_KEY, 'hex'), iv), x = Buffer.concat([c.update(t, 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), x]).toString('base64'); };
async function cleanup() {
  await db.session.deleteMany({ where: { member: { mobile: { startsWith: '98765081' } } } });
  const ids = (await db.member.findMany({ where: { mobile: { startsWith: '98765081' } }, select: { id: true } })).map((m) => m.id);
  for (const t of ['notification', 'document', 'invoice']) await db[t].deleteMany({ where: { memberId: { in: ids } } });
  await db.member.deleteMany({ where: MINE });
  await db.otp.deleteMany({ where: { mobile: { startsWith: '98765081' } } });
}
const mails = (type, to) => { const d = process.env.EMAIL_CAPTURE_DIR; return !d || !existsSync(d) ? [] : readdirSync(d).filter((f) => f.endsWith(`-${type}.json`)).map((f) => JSON.parse(readFileSync(`${d}/${f}`, 'utf8'))).filter((x) => x.to === to); };

/** Starts a second server with production rules on its own throwaway data. Resolves with its exit code, or null once it answers. */
function startServer(env, port) {
  const p = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(port)], { env: { ...process.env, ...env } });
  let out = ''; p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
  const done = new Promise((res) => p.on('exit', (c) => res(c)));
  return { out: () => out, stop: () => { p.kill(); return done; }, ready: async () => {
    for (let i = 0; i < 80; i++) {
      const r = await Promise.race([done.then((c) => ({ c: c ?? -1 })), fetch(`http://localhost:${port}/sign-in`).then((x) => (x.ok ? { c: null } : 0), () => 0)]);
      if (r) return r.c; await sleep(250);
    }
    return 'timeout';
  } };
}

(async () => {
  await cleanup();
  const cat = await db.category.findFirst({ where: { features: { contains: 'directory' } } });
  const base = { email: 'p2@example.in', dob: '1990-01-01', type: 'INDIVIDUAL', memberType: 'INDIVIDUAL', status: 'ACTIVE', categoryId: cat.id, validUntil: new Date(Date.now() + 200 * 864e5), data: '{}' };
  const login = async (id, createdAt = new Date()) => { const t = randomBytes(32).toString('base64url'); await db.session.create({ data: { id: createHash('sha256').update(t).digest('hex'), memberId: id, createdAt } }); return t; };
  const br = await chromium.launch();
  const open = async (token, headers) => { const c = await br.newContext(headers ? { extraHTTPHeaders: headers } : {}); if (token) await c.addCookies([{ name: 'becci_session', value: token, url: B }]); const p = await c.newPage(); p.bad = []; p.on('console', (m) => { if (/Content Security Policy/.test(m.text())) p.bad.push(m.text()); }); return p; };
  const tmp = mkdtempSync(path.join(tmpdir(), 'becci-p2-'));
  try {
    const a = await db.member.create({ data: { ...base, mobile: M(1), name: 'P2 A' } }), t1 = await login(a.id);
    const ck = { cookie: `becci_session=${t1}` };
    // A message left behind by a server that stopped before sending it.
    const addr = `p2.${Date.now()}@example.in`;
    const left = await db.outbox.create({ data: { kind: 'email', payload: encrypt(JSON.stringify({ kind: 'email', key: 'securityAlert', to: { email: addr, name: 'P2' }, data: { name: 'P2', event: 'Left behind', detail: 'x' }, opts: { idem: `p2:${addr}` } })), attempts: 1, nextAt: new Date() } }), leftAt = Date.now();

    console.log('Directory with 5,000 members');
    for (let k = 0; k < 10; k++) await db.member.createMany({ data: Array.from({ length: 500 }, (_, i) => ({ ...base, mobile: `60001${String(k * 500 + i).padStart(5, '0')}`, name: `P2 Bulk ${k * 500 + i}`, data: JSON.stringify({ enterpriseName: k * 500 + i === 4321 ? 'Zyxw 100% Mills' : `Firm ${i}`, products: 'cotton yarn, packaging and a longer line of products '.repeat(8), city: 'Warangal' }) })) });
    const get = async (q) => { const s = Date.now(), r = await fetch(`${B}/app/directory${q}`, { headers: ck }), h = await r.text(); return { ms: Date.now() - s, kb: h.length / 1024, h, st: r.status }; };
    await get(''); const first = await get(''), last = await get('?page=99999'), hit = await get('?q=zyxw'), pct = await get('?q=100%25%20mills');
    ok(first.st === 200 && first.kb < 200 && first.ms < 500, `first page ${first.kb.toFixed(0)} KB in ${first.ms} ms`);
    ok(last.st === 200 && last.kb < 200 && (last.h.match(/Request contact|Verified member/g) || []).length > 0, `last page ${last.kb.toFixed(0)} KB in ${last.ms} ms`);
    ok(/Zyxw 100% Mills/.test(hit.h) && !/Firm 7</.test(hit.h) && hit.ms < 500, `search finds one of 5,000 in ${hit.ms} ms`);
    ok(/Zyxw/.test(pct.h), 'a % in the search is taken literally');
    await db.member.deleteMany({ where: { name: { startsWith: 'P2 Bulk' } } });

    console.log('Database links');
    const refused = async (f) => f().then(() => false, (e) => e.code === 'P2003');
    ok(await refused(() => db.payment.create({ data: { memberId: 'nobody', receiptNo: 'P2-X', amount: 1, method: 'cash', paidOn: new Date(), purpose: 'other', recordedBy: 'x' } })), 'a payment for an unknown member is refused');
    ok(await refused(() => db.membershipOrder.create({ data: { memberId: a.id, orderId: 'P2-X', categoryId: 999999, purpose: 'joining', amount: 1, fee: 1 } })), 'an order for an unknown plan is refused');
    await db.payment.create({ data: { memberId: a.id, receiptNo: 'P2-Y', amount: 1, method: 'cash', paidOn: new Date(), purpose: 'other', recordedBy: 'x' } });
    ok(await db.member.delete({ where: { id: a.id } }).then(() => false, () => true), 'a member with a payment cannot be deleted from under it');
    await db.payment.deleteMany({ where: { receiptNo: 'P2-Y' } });

    console.log('Sign-in codes');
    const old = (n, ip) => Array.from({ length: n }, () => ({ mobile: M(1), codeHash: 'x', expiresAt: new Date(Date.now() - 1), channel: 'sms', ip, createdAt: new Date(Date.now() - 120_000) }));
    const ask = async (mobile, ip) => { const p = await open(null, { 'x-forwarded-for': ip }); await p.goto(`${B}/sign-in`); await p.fill('#mobile', mobile); await p.getByRole('button', { name: 'Send code' }).click(); await Promise.race([p.waitForURL('**/verify-otp**'), p.getByText(/Too many OTP/).waitFor()]); return p; };
    await db.otp.createMany({ data: old(5, '203.0.113.9') });
    const stranger = await ask(M(1), '203.0.113.9'); ok(!/verify-otp/.test(stranger.url()), 'the stranger who asked 5 times is stopped');
    const owner = await ask(M(1), '203.0.113.50'); ok(/verify-otp/.test(owner.url()), 'the owner can still ask for a code');
    await db.otp.deleteMany({ where: { mobile: M(1) } });
    await db.otp.createMany({ data: [['111222', 120], ['333444', 30]].map(([c, s]) => ({ mobile: M(1), codeHash: otpHash(M(1), c), expiresAt: new Date(Date.now() + 180_000), channel: 'sms', ip: 'z', createdAt: new Date(Date.now() - s * 1000) })) });
    await owner.getByLabel('Verification code').fill('111222'); await owner.getByRole('button', { name: 'Verify and continue' }).click(); await owner.waitForURL('**/dashboard');
    ok(true, 'an earlier code still works after a newer one was sent');
    const wrong = async (mobile) => { const p = await ask(mobile, '203.0.113.51'); const lead = (await p.locator('main').first().innerText()).replaceAll(mobile.slice(-4), 'N'); await p.getByLabel('Verification code').fill('000001'); await p.getByRole('button', { name: 'Verify and continue' }).click(); const m = await p.getByText(/That code is not right/).innerText(); await p.context().close(); return { lead: lead.replace(/\+91[ \d•]+N?/g, 'N').replace(/0:\d\d/, ''), m }; };
    const known = await wrong(M(1)), unknown = await wrong(M(77));
    ok(known.m === unknown.m && known.lead === unknown.lead, `registered and unregistered numbers get the same pages (${unknown.m})`);

    console.log('Sessions and contact changes');
    ok((await fetch(`${B}/dashboard`, { headers: { cookie: `becci_session=${await login(a.id, new Date(Date.now() - 61 * 864e5))}` }, redirect: 'manual' })).status === 307, 'a 61-day-old session has to sign in again');
    await db.otp.deleteMany({ where: { mobile: M(1) } });
    const w = await open(t1); await w.goto(`${B}/settings/email`);
    ok(await w.locator('#email').count() === 0, 'the email form is not shown before a code');
    await w.getByRole('button', { name: 'Send code' }).click(); await w.getByLabel('Verification code').fill('1234'); await w.getByRole('button', { name: 'Confirm it is me' }).click();
    let cap; w.on('request', (r) => { if (r.method() === 'POST' && (r.postData() || '').includes(addr)) cap = { h: r.headers(), b: r.postDataBuffer(), u: r.url() }; });
    await w.fill('#email', addr); await w.getByRole('button', { name: 'Save', exact: true }).click(); await w.waitForURL('**done=email');
    ok((await db.member.findUnique({ where: { id: a.id } })).email === addr, 'with the code, the email changes');
    await db.member.update({ where: { id: a.id }, data: { email: 'p2@example.in' } });
    const t2 = await login(a.id), replay = (cookie) => fetch(cap.u, { method: 'POST', redirect: 'manual', headers: { 'next-action': cap.h['next-action'], 'content-type': cap.h['content-type'], accept: 'text/x-component', origin: B, cookie }, body: cap.b }).then((r) => r.text());
    await replay(`becci_session=${t2}`); ok((await db.member.findUnique({ where: { id: a.id } })).email === 'p2@example.in', 'the same request from a session without a fresh code is refused');
    const proof = (await w.context().cookies()).find((c) => c.name === 'becci_fresh').value;
    await replay(`becci_session=${t2}; becci_fresh=${proof}`); ok((await db.member.findUnique({ where: { id: a.id } })).email === 'p2@example.in', 'the proof does not work in another session');
    await w.goto(`${B}/settings/mobile`); await w.fill('#mobile', M(2)); await w.getByRole('button', { name: 'Send code' }).click(); await w.waitForURL('**step=code'); await w.getByLabel('Verification code').fill('1234'); await w.getByRole('button', { name: 'Confirm new number' }).click(); await w.waitForURL('**done=mobile');
    ok((await db.member.findUnique({ where: { id: a.id } })).mobile === M(2) && !!(await db.session.findUnique({ where: { id: createHash('sha256').update(t2).digest('hex') } })).revokedAt, 'the number changes and other devices are signed out');

    console.log('Uploaded files');
    const png = readFileSync('public/icon-192.png'), fd = new FormData(); fd.set('file', new Blob([png], { type: 'image/png' }), 'a.png');
    await fetch(`${B}/api/profile-photo`, { method: 'POST', headers: { ...ck, origin: B }, body: fd });
    const doc = await db.document.findFirst({ where: { memberId: a.id }, orderBy: { createdAt: 'desc' } });
    const disk = readFileSync(path.join(process.env.UPLOAD_DIR, doc.file));
    ok(disk.subarray(0, 7).toString() === 'BECCIF1' && !disk.includes(Buffer.from('PNG')), 'the file on disk is unreadable');
    const back = await fetch(`${B}/api/avatar/${a.id}`, { headers: ck }); ok(back.status === 200 && Buffer.from(await back.arrayBuffer()).equals(png), 'the site returns the original picture');
    writeFileSync(path.join(process.env.UPLOAD_DIR, doc.file), png); // as stored before this change
    const plain = await fetch(`${B}/api/avatar/${a.id}`, { headers: ck }); ok(plain.status === 200 && Buffer.from(await plain.arrayBuffer()).equals(png), 'a file stored before this change still opens');
    rmSync(path.join(process.env.UPLOAD_DIR, doc.file), { force: true });

    console.log('Script policy');
    const csp = async () => (await fetch(`${B}/sign-in`)).headers.get('content-security-policy') || '';
    const c1 = await csp(), c2 = await csp(), nonce = (s) => (s.match(/'nonce-([^']+)'/) || [])[1];
    ok(nonce(c1) && nonce(c1) !== nonce(c2) && /frame-ancestors 'none'/.test(c1) && /object-src 'none'/.test(c1), 'every page has its own one-time nonce, with the earlier rules kept');
    const s = await open(null);
    await s.route(`${B}/sign-in`, async (r) => { const x = await r.fetch(); await r.fulfill({ response: x, body: (await x.text()).replace('</body>', '<script>window.__injected=1</script></body>') }); });
    await s.goto(`${B}/sign-in`); await s.waitForLoadState('networkidle');
    ok(!(await s.evaluate(() => window.__injected)) && s.bad.length > 0, 'an inline script added to the page is blocked');
    const clean = await open(t1); for (const u of ['/sign-in', '/dashboard', '/upgrade', '/messages', '/marketplace', '/settings', '/passport', '/offline', '/register/details', '/no-such-page']) { await clean.goto(B + u); await clean.waitForLoadState('networkidle').catch(() => {}); }
    ok(clean.bad.length === 0, `our own pages run with nothing blocked${clean.bad.length ? `: ${clean.bad[0].slice(0, 200)}` : ''}`);

    console.log('Old portal pages');
    for (const [from, to] of [['/app/notifications', '/notifications'], ['/app/devices', '/settings/devices'], ['/app/support/12', '/support'], ['/app/requests', '/community?tab=connections'], ['/app/networking', '/referrals'], ['/app/marketplace/3', '/marketplace']]) {
      const r = await fetch(B + from, { headers: ck, redirect: 'manual' }), at = r.headers.get('location') || '';
      ok(r.status === 307 && at.replace(B, '') === to && (await fetch(B + to, { headers: ck })).status === 200, `${from} → ${to}`);
    }

    const portal = await (await fetch(`${B}/app`, { headers: ck })).text();
    ok(!/href="\/app\/(notifications|devices|support|requests|networking|marketplace)/.test(portal) && /href="\/settings\/devices"/.test(portal), 'the remaining old page links straight to the new ones');
    const asker = await db.member.create({ data: { ...base, mobile: M(3), name: 'P2 Asker' } });
    const req = await db.contactRequest.create({ data: { fromId: asker.id, toId: a.id, expiresAt: new Date(Date.now() + 864e5) } });
    const cn = await open(t1); await cn.goto(`${B}/community?tab=connections`); await cn.getByRole('button', { name: 'Block', exact: true }).click(); await cn.getByText('Member blocked').waitFor();
    ok((await db.contactRequest.findUnique({ where: { id: req.id } })).status === 'blocked', 'a request can still be blocked');
    await db.contactRequest.delete({ where: { id: req.id } });

    console.log('Invoicing follows the membership level');
    {
      const f = await db.member.create({ data: { ...base, mobile: M(4), name: 'P2 Free' } }), tf = await login(f.id), fk = { cookie: `becci_session=${tf}` };
      const doc = (kind, number) => db.invoice.create({ data: { memberId: f.id, kind, status: 'draft', number, buyer: JSON.stringify({ name: 'P2 Level Customer' }), invoiceDate: new Date(), dueDate: new Date(), total: 1000 } });
      const inv = await doc('invoice', 'P2L/0001'), quo = await doc('quote', 'P2LQ/0001');
      const at = async (u) => { const r = await fetch(B + u, { headers: fk, redirect: 'manual' }); return `${r.status} ${(r.headers.get('location') || '').replace(B, '')}`.trim(); };
      const pages = ['/m/business/invoices', `/m/business/invoices/${inv.id}`, '/m/business/invoice/new', '/m/business/quotes', `/m/business/quotes/${quo.id}`], pdfs = [`/invoices/${inv.id}/pdf`, `/quotes/${quo.id}/pdf`];
      const all = async (us) => (await Promise.all(us.map(at))).join(' | ');
      ok((await all(pages)) === pages.map(() => '200').join(' | ') && (await all(pdfs)) === '200 | 200', 'paid member: mobile invoicing pages and PDFs open');
      const del = async (p) => {
        await p.getByRole('button', { name: 'Delete draft' }).first().click();
        const sent = p.waitForResponse((r) => !!r.request().headers()['next-action']);
        await p.getByRole('alertdialog').getByRole('button', { name: /^Delete/ }).click(); return (await sent).status();
      };
      const spare = await doc('invoice', 'P2L/0002'), c1 = await open(tf); await c1.goto(`${B}/invoices/${spare.id}`); await c1.waitForLoadState('networkidle');
      ok((await del(c1)) < 400 && !(await db.invoice.findUnique({ where: { id: spare.id } })), 'paid member: deleting a draft works');
      // Pages opened while the membership was paid, used after it went back to the free level.
      const q1 = await open(tf), i1 = await open(tf);
      await q1.goto(`${B}/quotes/${quo.id}`); await i1.goto(`${B}/invoices/${inv.id}`); await Promise.all([q1, i1].map((p) => p.waitForLoadState('networkidle')));
      await db.member.update({ where: { id: f.id }, data: { status: 'APPROVED', categoryId: null, validUntil: null } });
      for (const p of [q1, i1]) ok((await del(p)) === 500, 'free member: deleting from a page opened earlier is refused');
      ok(await db.invoice.count({ where: { memberId: f.id } }) === 2, 'free member: nothing was deleted');
      ok((await all(pages)) === pages.map(() => '307 /m/business').join(' | '), `free member: mobile invoicing pages are closed (${await all(pages)})`);
      ok((await all(pdfs)) === '403 | 403', 'free member: PDFs are closed');
      const mb = await open(tf); await mb.goto(`${B}/m/business`); await mb.locator('[data-invoicing-locked] a[href="/upgrade"]').waitFor();
      ok(await mb.locator('a[href*="/invoice"], a[href*="/quote"]').count() === 0, 'free member: Business tab offers the plans and no invoicing links');
      await mb.goto(`${B}/m`); ok(await mb.locator('a[href*="/m/business/invoice"], a[href*="/m/business/quote"]').count() === 0, 'free member: mobile Home has no invoicing links');
      const hits = await (await fetch(`${B}/api/search?q=P2L`, { headers: fk })).text(); ok(!hits.includes(inv.id) && !hits.includes(quo.id), 'free member: search leaves invoices out');
      await db.invoice.deleteMany({ where: { memberId: f.id } });
    }

    console.log('Start-up');
    mkdirSync(path.join(tmp, 'd', 'backups'), { recursive: true }); mkdirSync(path.join(tmp, 'd', 'up')); const file = path.join(tmp, 'd', 'x.db');
    await db.$executeRawUnsafe(`VACUUM INTO '${file}'`); writeFileSync(path.join(tmp, 'd', 'backups', 'becci-1.db'), 'x');
    const upName = `${'c'.repeat(32)}.pdf`; writeFileSync(path.join(tmp, 'd', 'up', upName), '%PDF-1.4 old'); chmodSync(file, 0o644); chmodSync(path.join(tmp, 'd'), 0o755);
    const prod = { APP_ENV: 'production', ALLOW_TEST_OTP: '', TEST_MOBILES: '', QUICK_LOGIN: '', EMAIL_TRANSPORT: '', BACKUP_DIR: '', DATABASE_URL: `file:${file}`, UPLOAD_DIR: path.join(tmp, 'd', 'up'), NEXT_PUBLIC_SITE_URL: 'https://example.in', CRON_SECRET: 'c'.repeat(32), OTP_SECRET: 's'.repeat(40), DATA_ENCRYPTION_KEY: 'cd'.repeat(32), CSP_SCRIPTS: '', RESEND_API_KEY: '' };
    const no = startServer({ ...prod, OTP_SECRET: '' }, 3061), code = await no.ready();
    ok(code === 1 && /OTP_SECRET is not set/.test(no.out()), `without OTP_SECRET the server refuses to start (exit ${code})`); if (code === null) await no.stop();
    const yes = startServer(prod, 3062), up = await yes.ready();
    ok(up === null, `with every setting it starts${up === null ? '' : `: ${up} ${yes.out().slice(-300)}`}`);
    if (up === null) {
      for (let i = 0; i < 20 && readFileSync(path.join(tmp, 'd', 'up', upName)).subarray(0, 7).toString() !== 'BECCIF1'; i++) await sleep(200);
      const mode = (...p) => (statSync(path.join(tmp, 'd', ...p)).mode & 0o777).toString(8);
      ok([mode('x.db'), mode('backups', 'becci-1.db'), mode('up', upName)].every((m) => m === '600') && [mode(), mode('up'), mode('backups')].every((m) => m === '700'), 'database, backups and uploads: only the server account can read them');
      ok(readFileSync(path.join(tmp, 'd', 'up', upName)).subarray(0, 7).toString() === 'BECCIF1', 'files stored earlier are encrypted at start-up');
      ok(readFileSync(file).subarray(18, 20).equals(Buffer.from([2, 2])), 'the database is in WAL mode');
      const h = (await fetch('http://localhost:3062/sign-in')).headers;
      ok(/'nonce-/.test(h.get('content-security-policy-report-only') || '') && !/script-src/.test(h.get('content-security-policy') || ''), 'without CSP_SCRIPTS the script policy only reports');
      await yes.stop();
    }

    console.log('Many people at once');
    const busy = await Promise.all(Array.from({ length: 60 }, async (_, i) => { const s = Date.now(), r = i % 3 ? await fetch(`${B}${['/dashboard', '/app/directory', '/notifications'][i % 3]}`, { headers: ck }) : await fetch(`${B}/api/profile-photo`, { method: 'POST', headers: { ...ck, origin: B }, body: (() => { const f = new FormData(); f.set('file', new Blob([png], { type: 'image/png' }), 'a.png'); return f; })() }); await r.arrayBuffer(); return { st: r.status, ms: Date.now() - s }; }));
    const slow = Math.max(...busy.map((x) => x.ms)); ok(busy.every((x) => x.st < 500) && slow < 10_000, `60 requests together, 20 of them saving: none failed, slowest ${slow} ms`);
    for (const d of await db.document.findMany({ where: { memberId: a.id } })) rmSync(path.join(process.env.UPLOAD_DIR, d.file), { force: true });

    console.log('Message queue');
    let row; for (; Date.now() - leftAt < 75_000; await sleep(1000)) { row = await db.outbox.findUnique({ where: { id: left.id } }); if (row.doneAt) break; }
    ok(!!row.doneAt && row.payload === '' && mails('securityAlert', addr).some((x) => /left behind/i.test(x.text)), 'a message left by a stopped server is sent once, and its content is removed');
    ok(mails('securityAlert', addr).filter((x) => /left behind/i.test(x.text)).length === 1 && (await db.outbox.count({ where: { doneAt: { not: null }, payload: { not: '' } } })) === 0, 'finished messages keep no content');
  } finally { rmSync(tmp, { recursive: true, force: true }); await br.close(); await cleanup(); await db.$disconnect(); }
  console.log(fails ? `P2 REPAIRS: ${fails} FAILED` : 'P2 REPAIRS PASS'); process.exit(fails ? 1 : 0);
})().catch(async (e) => { console.error('FAIL', e); await cleanup().catch(() => {}); process.exit(1); });
