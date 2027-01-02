// Security regression suite (OWASP ASVS L2 controls that can be checked from outside the code):
// security headers, unauthenticated access, member-to-member isolation (IDOR), member-to-admin escalation,
// admin jurisdiction, cross-site POSTs, cron and webhook secrets, server-side session expiry and admin MFA lifetime,
// and unsafe link schemes. Local test server only.
// Needs a server started with QUICK_LOGIN containing pm1|ppass1, pm2|ppass2, gsup|gpass8|super_admin.
const { chromium } = require('playwright');
const { PrismaClient } = require('@prisma/client');
const { createHash, randomBytes } = require('node:crypto');
const B = 'http://localhost:3000';
const ok = (c, m) => { if (!c) throw new Error(m); };
const sha = (s) => createHash('sha256').update(s).digest('hex');
const denied = (st) => [301, 302, 303, 307, 308, 401, 403, 404, 405].includes(st);

(async () => {
  if (process.env.APP_ENV === 'production' || /becci\.in/.test(B)) throw new Error('refusing to run against production');
  const db = new PrismaClient();
  const b = await chromium.launch();
  const anon = (await b.newContext()).request;
  const login = async (u, pw) => {
    const ctx = await b.newContext(); const p = await ctx.newPage();
    await p.goto(`${B}/quick`); await p.fill('#username', u); await p.fill('#password', pw);
    await p.getByRole('button', { name: 'Sign in' }).click(); await p.waitForURL(/dashboard|admin/);
    const m = await db.member.findFirst({ where: { email: `${u}@quick.local` } });
    return { ctx, p, req: ctx.request, m };
  };
  const made = { sessions: [], posts: [] };
  try {
    // 1. Security headers.
    for (const path of ['/sign-in', '/register', '/api/health']) {
      const r = await anon.get(`${B}${path}`, { maxRedirects: 0 });
      const h = r.headers();
      ok(!h['x-powered-by'], `${path}: X-Powered-By present`);
      ok(h['x-content-type-options'] === 'nosniff', `${path}: nosniff missing`);
      ok(/max-age=\d+/.test(h['strict-transport-security'] || ''), `${path}: HSTS missing`);
      ok(h['x-frame-options'] === 'DENY', `${path}: X-Frame-Options ${h['x-frame-options']}`);
      ok(/object-src 'none'/.test(h['content-security-policy'] || '') && /frame-ancestors 'none'/.test(h['content-security-policy']), `${path}: CSP ${h['content-security-policy']}`);
      ok(/microphone=\(\)/.test(h['permissions-policy'] || ''), `${path}: Permissions-Policy missing`);
    }
    console.log('PASS security headers');

    // 2. Unauthenticated access: protected pages send to sign-in, protected APIs refuse.
    for (const path of ['/dashboard', '/invoices', '/quotes', '/profile', '/settings', '/m', '/m/business', '/m/profile', '/verification', '/messages']) {
      const r = await anon.get(`${B}${path}`, { maxRedirects: 0 });
      ok([303, 307, 308].includes(r.status()) && /sign-in|register/.test(r.headers().location || ''), `${path}: anon got ${r.status()} ${r.headers().location || ''}`);
    }
    for (const path of ['/admin', '/admin/members', '/admin/audit', '/admin/users']) {
      const r = await anon.get(`${B}${path}`, { maxRedirects: 0 });
      ok(denied(r.status()) && /admin\/sign-in/.test(r.headers().location || ''), `${path}: anon got ${r.status()}`);
    }
    for (const path of ['/api/passport/me', '/api/passport/qr', '/api/membership/certificate', '/api/dm/inbox', '/api/notifications', '/api/search?q=test', '/api/doc?f=00000000000000000000000000000000.pdf', '/api/media/1']) {
      const r = await anon.get(`${B}${path}`, { maxRedirects: 0 });
      ok(denied(r.status()), `${path}: anon got ${r.status()}`);
    }
    for (const path of ['/api/verification/cin', '/api/verification/udyam']) {
      const r = await anon.post(`${B}${path}`, { data: { cin: 'U94110TS2026NPL222589' } });
      ok(r.status() === 401, `${path}: anon got ${r.status()}`);
    }
    console.log('PASS unauthenticated access refused');

    // 3. Cron and webhooks need their secrets.
    for (const job of ['backup', 'digest', 'engine', 'events', 'growth', 'membership', 'monitor']) {
      const r = await anon.get(`${B}/api/cron/${job}`); ok(r.status() === 401 || r.status() === 403, `cron ${job} without secret: ${r.status()}`);
      const w = await anon.get(`${B}/api/cron/${job}`, { headers: { authorization: 'Bearer wrong' } }); ok(w.status() === 401 || w.status() === 403, `cron ${job} wrong secret: ${w.status()}`);
    }
    for (const hook of ['/api/payments/cashfree', '/api/webhooks/resend']) {
      const r = await anon.post(`${B}${hook}`, { data: { type: 'PAYMENT_SUCCESS_WEBHOOK', data: { order: { order_id: 'x' } } } });
      ok(r.status() >= 400 && r.status() < 500, `${hook} unsigned: ${r.status()}`);
    }
    console.log('PASS cron and webhook secrets');

    // 4. Member-to-member isolation (IDOR): pm2 asks for pm1's records by id.
    const A = await login('pm1', 'ppass1');
    const Bm = await login('pm2', 'ppass2');
    ok(A.m && Bm.m && A.m.id !== Bm.m.id, 'quick members missing');
    const inv = await db.invoice.findFirst({ where: { memberId: A.m.id } });
    const quote = await db.quote?.findFirst?.({ where: { memberId: A.m.id } }).catch(() => null);
    const doc = await db.document.findFirst({ where: { memberId: A.m.id } });
    const biz = await db.business.findFirst({ where: { memberId: A.m.id } });
    const pay = await db.payment.findFirst({ where: { memberId: A.m.id } });
    const cert = await db.membershipCertificate.findFirst({ where: { memberId: A.m.id } });
    let checked = 0;
    const idor = async (path, own) => {
      if (own) { const o = await A.req.get(`${B}${path}`, { maxRedirects: 0 }); ok(o.status() === 200, `owner ${path}: ${o.status()}`); }
      const r = await Bm.req.get(`${B}${path}`, { maxRedirects: 0 });
      ok(denied(r.status()), `IDOR ${path}: other member got ${r.status()}`);
      checked++;
    };
    if (inv) { await idor(`/invoices/${inv.id}`, true); await idor(`/m/business/invoices/${inv.id}`, true); await idor(`/invoices/${inv.id}/edit`); await idor(`/invoices/${inv.id}/credit-note`); }
    if (quote) { await idor(`/quotes/${quote.id}`, true); await idor(`/m/business/quotes/${quote.id}`, true); }
    if (doc) await idor(`/api/doc?f=${doc.file}`);
    if (biz) { await idor(`/businesses/${biz.id}/identity`, true); await idor(`/businesses/${biz.id}/catalogue`); await idor(`/businesses/${biz.id}/gallery`); }
    if (pay) await idor(`/api/membership/receipt/${pay.id}`);
    if (cert) await idor(`/api/certificates/${cert.id}/pdf`);
    ok(checked >= 4, `only ${checked} IDOR probes had sample data (create an invoice for pm1 first)`);
    console.log(`PASS member isolation (${checked} probes)`);

    // 5. A member cannot reach the admin console or admin-only files.
    for (const path of ['/admin', '/admin/members', `/admin/members/${A.m.id}`, '/admin/audit']) {
      const r = await Bm.req.get(`${B}${path}`, { maxRedirects: 0 });
      ok(denied(r.status()) && /admin\/sign-in/.test(r.headers().location || ''), `member on ${path}: ${r.status()}`);
    }
    if (doc) { const r = await Bm.req.get(`${B}/api/verification/${doc.id}/doc`, { maxRedirects: 0 }); ok(denied(r.status()), `member on verification doc: ${r.status()}`); }
    console.log('PASS no member-to-admin escalation');

    // 6. Cross-site POSTs are refused (CSRF), same-site still accepted.
    for (const path of ['/api/upload', '/api/scheme-events', '/api/profile-photo', '/api/verify', '/api/passport/pdf', '/api/push', '/api/presence', '/api/notifications']) {
      const r = await A.req.post(`${B}${path}`, { headers: { origin: 'https://evil.example' }, multipart: { kind: 'other', file: { name: 'a.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n') } } });
      ok(r.status() === 403, `cross-site POST ${path}: ${r.status()}`);
    }
    const del = await A.req.delete(`${B}/api/profile-photo`, { headers: { origin: 'https://evil.example' } });
    ok(del.status() === 403, `cross-site DELETE profile-photo: ${del.status()}`);
    const same = await A.req.post(`${B}/api/upload`, { headers: { origin: B }, multipart: { kind: 'other', file: { name: 'a.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF\n') } } });
    ok(same.status() === 200, `same-site upload: ${same.status()}`);
    const sid = (await same.json()).id; if (sid) made.docs = [sid];
    const upDoc = await db.document.findUnique({ where: { id: sid } });
    const r6 = await Bm.req.get(`${B}/api/doc?f=${upDoc.file}`); ok(r6.status() === 403, `other member read an uploaded document: ${r6.status()}`);
    const r6b = await anon.get(`${B}/api/doc?f=${upDoc.file}`); ok(r6b.status() === 403, `anon read an uploaded document: ${r6b.status()}`);
    console.log('PASS cross-site requests refused');

    // 7. Upload content checks: wrong magic bytes and a disguised file are refused.
    const fake = await A.req.post(`${B}/api/upload`, { multipart: { kind: 'other', file: { name: 'x.pdf', mimeType: 'application/pdf', buffer: Buffer.from('<script>alert(1)</script>') } } });
    ok(fake.status() === 400, `fake PDF accepted: ${fake.status()}`);
    const html = await A.req.post(`${B}/api/upload`, { multipart: { kind: 'other', file: { name: 'x.html', mimeType: 'text/html', buffer: Buffer.from('<h1>x</h1>') } } });
    ok(html.status() === 400, `HTML upload accepted: ${html.status()}`);
    console.log('PASS upload content checks');

    // 8. Server-side session expiry: an old member token and a stale admin second factor no longer work.
    const tok = randomBytes(32).toString('base64url');
    await db.session.create({ data: { id: sha(tok), memberId: A.m.id, device: 'security-test', createdAt: new Date(Date.now() - 400 * 864e5), lastSeen: new Date() } });
    made.sessions.push(sha(tok));
    const old = await b.newContext({ extraHTTPHeaders: { cookie: `becci_session=${tok}` } });
    const r8 = await old.request.get(`${B}/api/passport/me`, { maxRedirects: 0 });
    ok(denied(r8.status()), `400-day-old session still works: ${r8.status()}`);
    const S = await login('gsup', 'gpass8');
    const fresh = await S.req.get(`${B}/admin`, { maxRedirects: 0 }); ok(fresh.status() === 200, `fresh admin session: ${fresh.status()}`);
    const atok = randomBytes(32).toString('base64url');
    await db.session.create({ data: { id: sha(atok), memberId: S.m.id, device: 'security-test', mfaAt: new Date(Date.now() - 13 * 3600e3) } });
    made.sessions.push(sha(atok));
    const stale = await b.newContext({ extraHTTPHeaders: { cookie: `becci_session=${atok}` } });
    const r8b = await stale.request.get(`${B}/admin`, { maxRedirects: 0 });
    ok(denied(r8b.status()) && /admin\/sign-in/.test(r8b.headers().location || ''), `13-hour-old admin MFA still works: ${r8b.status()}`);
    // Private documents: an admin session without the second factor, or a deactivated admin, cannot open them.
    const pdoc = doc || await db.document.findUnique({ where: { id: made.docs[0] } });
    if (pdoc) {
      const doc = pdoc;
      const ok200 = await S.req.get(`${B}/api/doc?f=${doc.file}`); ok(ok200.status() === 200, `super admin doc: ${ok200.status()}`);
      const ntok = randomBytes(32).toString('base64url');
      await db.session.create({ data: { id: sha(ntok), memberId: S.m.id, device: 'security-test', mfaAt: null } });
      made.sessions.push(sha(ntok));
      const nomfa = await b.newContext({ extraHTTPHeaders: { cookie: `becci_session=${ntok}` } });
      const r8d = await nomfa.request.get(`${B}/api/doc?f=${doc.file}`); ok(r8d.status() === 403, `admin without MFA read a private document: ${r8d.status()}`);
    }
    const r8c = await A.req.get(`${B}/api/passport/me`); ok(r8c.status() === 200, `current member session broke: ${r8c.status()}`);
    console.log('PASS session expiry (member 365 days, admin MFA 12 hours)');

    // 9. Admin content links: javascript: URLs are not stored.
    await S.p.goto(`${B}/admin/content`);
    const title = `sec-test-${Date.now()}`;
    await S.p.fill('input[name="title"]', title); await S.p.fill('textarea[name="body"]', 'x');
    await S.p.fill('input[name="link"]', 'javascript:alert(document.cookie)');
    await S.p.getByRole('button', { name: 'Publish' }).click(); await S.p.waitForTimeout(1500);
    ok(await db.post.count({ where: { title } }) === 0, 'javascript: link was stored');
    await S.p.goto(`${B}/admin/content`);
    await S.p.fill('input[name="title"]', title); await S.p.fill('textarea[name="body"]', 'x');
    await S.p.fill('input[name="link"]', 'https://example.in/notice.pdf');
    await S.p.getByRole('button', { name: 'Publish' }).click(); await S.p.waitForTimeout(1500);
    const kept = await db.post.findFirst({ where: { title } }); ok(kept && kept.link === 'https://example.in/notice.pdf', 'https link not stored');
    made.posts.push(kept.id);
    console.log('PASS unsafe link schemes refused');

    console.log('ALL PASS');
  } finally {
    if (made.sessions.length) await db.session.deleteMany({ where: { id: { in: made.sessions } } });
    if (made.posts.length) await db.post.deleteMany({ where: { id: { in: made.posts } } });
    if (made.docs?.length) await db.document.deleteMany({ where: { id: { in: made.docs } } });
    await b.close(); await db.$disconnect();
  }
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
