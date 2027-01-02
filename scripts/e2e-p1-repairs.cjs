// E2E for the audit's P1 repairs: parallel sign-in guesses, staff password lockout, payment recovery, lost updates,
// Innovation Hub with more than 1,000 members, email confirmation, backup and the single cron job.
// Needs: server on :3000 with test OTP, CRON_SECRET, CASHFREE_* pointing at scripts/mock-cashfree.cjs (port 4597).
// Creates its own rows and removes them. Local / CI databases only.
const { chromium } = require('playwright');
const { createHmac, createHash, randomBytes, scryptSync } = require('node:crypto');
const { existsSync, readdirSync, readFileSync } = require('node:fs');
const { PrismaClient } = require('@prisma/client');
if (process.env.APP_ENV === 'production') throw new Error('Refusing to run against production data');
const B = process.env.E2E_BASE || 'http://localhost:3000', MOCK = 'http://127.0.0.1:4597';
const db = new PrismaClient();
const M = (n) => `98765080${String(n).padStart(2, '0')}`;
let fails = 0; const ok = (c, m) => { if (c) console.log('  ok  ', m); else { fails++; console.log('  FAIL', m); } };
const otpHash = (mobile, c) => createHmac('sha256', process.env.OTP_SECRET || 'dev').update(`${mobile}:${c}`).digest('hex');
const tally = (r) => r.reduce((o, k) => ({ ...o, [k]: (o[k] || 0) + 1 }), {});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function cleanup() {
  const ids = (await db.member.findMany({ where: { OR: [{ mobile: { startsWith: '98765080' } }, { name: 'P1 Bulk' }, { loginId: 'p1staff' }] }, select: { id: true } })).map((m) => m.id);
  for (let i = 0; i < ids.length; i += 500) {
    const memberId = { in: ids.slice(i, i + 500) };
    for (const t of ['business', 'notification', 'session', 'membershipCertificate', 'feeWaiver', 'membershipOrder', 'payment']) await db[t].deleteMany({ where: { memberId } });
    await db.member.deleteMany({ where: { id: memberId } });
  }
  await db.otp.deleteMany({ where: { mobile: { startsWith: '98765080' } } });
  await db.$executeRawUnsafe('DROP TRIGGER IF EXISTS p1_fail');
}
/** Captures a server action sent by the page so it can be replayed. */
async function capture(p, press, has) {
  let cap; const on = (r) => { if (r.method() === 'POST' && r.headers()['next-action'] && (r.postData() || '').includes(has)) cap = { h: r.headers(), b: r.postData(), u: r.url() }; };
  p.on('request', on); await press(); for (let i = 0; i < 40 && !cap; i++) await sleep(100); p.off('request', on);
  if (!cap) throw new Error('action not captured');
  return (cookie, from, to) => fetch(cap.u, { method: 'POST', redirect: 'manual', headers: { 'next-action': cap.h['next-action'], 'content-type': cap.h['content-type'], accept: 'text/x-component', origin: B, cookie, ...(cap.h['next-router-state-tree'] ? { 'next-router-state-tree': cap.h['next-router-state-tree'] } : {}) }, body: cap.b.split(from).join(to) });
}
(async () => {
  await cleanup();
  const fee = { fee: { gt: 0 } };
  const cat = (await db.category.findFirst({ where: { ...fee, NOT: { term: 'lifetime' } } })) ?? (await db.category.findFirst({ where: fee }));
  const base = { email: 'p1@example.in', dob: '1990-01-01', type: 'INDIVIDUAL', memberType: 'INDIVIDUAL', status: 'ACTIVE', categoryId: cat.id, validUntil: new Date(Date.now() + 200 * 864e5), data: '{}' };
  const login = async (id) => { const t = randomBytes(32).toString('base64url'); await db.session.create({ data: { id: createHash('sha256').update(t).digest('hex'), memberId: id } }); return `becci_session=${t}`; };
  const br = await chromium.launch();
  try {
    console.log('Sign-in code: guesses sent together');
    const ma = await db.member.create({ data: { ...base, mobile: M(1), name: 'P1 A' } });
    const fresh = async () => { await db.otp.deleteMany({ where: { mobile: M(1) } }); await db.otp.create({ data: { mobile: M(1), codeHash: otpHash(M(1), '654321'), expiresAt: new Date(Date.now() + 3e5), channel: 'sms', ip: 't' } }); };
    const ctx = await br.newContext(); await ctx.addCookies([{ name: 'becci_otp_mobile', value: M(1), url: B }]);
    const p = await ctx.newPage(); await fresh(); await p.goto(`${B}/verify-otp?mode=signin`);
    await p.getByLabel('Verification code').fill('111111');
    const send = await capture(p, () => p.getByRole('button', { name: 'Verify and continue' }).click(), '111111');
    const guess = async (c) => { const r = await send(`becci_otp_mobile=${M(1)}`, '111111', c); const t = await r.text(); return /becci_session=/.test(r.headers.get('set-cookie') || '') ? 'in' : /"kind":"wrong"/.test(t) ? 'wrong' : /"kind":"limit"/.test(t) ? 'limit' : /"kind":"expired"/.test(t) ? 'expired' : `other${r.status}`; };
    await sleep(300); await fresh();
    const many = tally(await Promise.all(Array.from({ length: 300 }, (_, i) => guess(String(100000 + i)))));
    ok((many.wrong || 0) <= 4 && !many.in && (await db.otp.findFirst({ where: { mobile: M(1) } })).attempts === 5, `300 wrong codes at once: 5 tries used (${JSON.stringify(many)})`);
    await fresh();
    const right = tally(await Promise.all(Array.from({ length: 5 }, () => guess('654321'))));
    ok(right.in === 1, `the right code sent 5 times at once signs in once (${JSON.stringify(right)})`);

    console.log('Staff password: guesses sent together');
    const salt = randomBytes(16);
    const pw = (s) => `scrypt$${salt.toString('base64')}$${scryptSync(s, salt, 64, { N: 16384, r: 8, p: 1 }).toString('base64')}`;
    const st = await db.member.create({ data: { ...base, mobile: M(2), name: 'P1 Staff', role: 'admin', adminRole: 'moderator', adminActive: true, loginId: 'p1staff', passwordHash: pw('Right-Pass-2027!') } });
    const q = await (await br.newContext()).newPage(); await q.goto(`${B}/admin/sign-in`);
    if (!(await q.locator('[name=loginId]').count())) await q.getByText(/staff ID/i).first().click();
    await q.locator('[name=loginId]').fill('p1staff'); await q.locator('[name=password]').fill('Wrong-Pass-0000!');
    const staff = await capture(q, () => q.locator('[name=password]').press('Enter'), 'Wrong-Pass-0000!');
    await sleep(600); await db.member.update({ where: { id: st.id }, data: { pwFails: 0, pwLockedUntil: null } });
    await db.auditLog.deleteMany({ where: { actorId: st.id } });
    await Promise.all(Array.from({ length: 40 }, (_, i) => staff('', 'Wrong-Pass-0000!', `Wrong-Pass-${1000 + i}!`).then((r) => r.text())));
    const s2 = await db.member.findUnique({ where: { id: st.id } });
    ok(!!s2.pwLockedUntil && s2.pwLockedUntil > new Date(), '40 wrong passwords at once: the account locks');
    ok(!/becci_session=/.test((await staff('', 'Wrong-Pass-0000!', 'Right-Pass-2027!')).headers.get('set-cookie') || ''), 'even the right password is refused while locked');
    await db.member.update({ where: { id: st.id }, data: { pwFails: 0, pwLockedUntil: null } });
    ok(/becci_session=/.test((await staff('', 'Wrong-Pass-0000!', 'Right-Pass-2027!')).headers.get('set-cookie') || ''), 'the right password works after the lock ends');
    await db.auditLog.deleteMany({ where: { actorId: st.id } });

    console.log('Payment: saving fails after Cashfree took the money');
    const H = { 'x-client-id': process.env.CASHFREE_APP_ID || 'TEST_APP_ID', 'x-client-secret': process.env.CASHFREE_SECRET_KEY || 'cf_test_secret', 'content-type': 'application/json' };
    const hook = async (id) => { const raw = JSON.stringify({ type: 'PAYMENT_SUCCESS_WEBHOOK', data: { order: { order_id: id } } }), t = String(Date.now()); return (await fetch(`${B}/api/payments/cashfree`, { method: 'POST', headers: { 'x-webhook-timestamp': t, 'x-webhook-signature': createHmac('sha256', H['x-client-secret']).update(t + raw).digest('base64') }, body: raw })).status; };
    const order = async (m, purpose) => { const id = `BECCI-MEM-P1-${Date.now()}-${purpose}`; await fetch(`${MOCK}/pg/orders`, { method: 'POST', headers: H, body: JSON.stringify({ order_id: id, order_amount: cat.fee, order_currency: 'INR', customer_details: { customer_id: m.id, customer_phone: m.mobile }, order_meta: { return_url: B } }) }); await db.membershipOrder.create({ data: { orderId: id, memberId: m.id, categoryId: cat.id, purpose, amount: cat.fee, fee: cat.fee, cfOrderId: 'x' } }); await fetch(`${MOCK}/__paid/${id}`, { method: 'POST' }); return id; };
    const failOn = (what) => db.$executeRawUnsafe(`CREATE TRIGGER p1_fail BEFORE ${what} BEGIN SELECT RAISE(ABORT,'simulated failure'); END`);
    const mend = () => db.$executeRawUnsafe('DROP TRIGGER IF EXISTS p1_fail');
    const mj = await db.member.create({ data: { ...base, mobile: M(3), name: 'P1 Join', status: 'APPROVED', validUntil: null, categoryId: null } });
    const o1 = await order(mj, 'joining');
    await failOn('INSERT ON Payment'); const c1 = await hook(o1); await mend();
    ok(c1 === 500, 'the webhook answers 500, so Cashfree sends it again');
    const r1 = await (await fetch(`${B}/upgrade/return?order_id=${o1}`, { headers: { cookie: await login(mj.id) } })).text(); // opening the page also retries
    ok(r1.includes('data-payment-result="paid"') || r1.includes('data-payment-result="processing"'), 'the result page never claims more than is true');
    await hook(o1);
    ok((await db.payment.count({ where: { memberId: mj.id } })) === 1 && (await db.member.findUnique({ where: { id: mj.id } })).status === 'ACTIVE', 'after the retry: one receipt, membership ACTIVE');
    // Renewal stops after the term was given but before the order was closed: the next try must not add a second term.
    const mr = await db.member.create({ data: { ...base, mobile: M(4), name: 'P1 Renew' } });
    const o2 = await order(mr, 'renewal');
    await failOn(`UPDATE OF paymentId ON MembershipOrder WHEN NEW.paymentId IS NOT NULL`); await hook(o2); await mend();
    const v1 = (await db.member.findUnique({ where: { id: mr.id } })).validUntil;
    await fetch(`${B}/api/cron/monitor`, { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } });
    const v2 = (await db.member.findUnique({ where: { id: mr.id } })).validUntil, done = await db.membershipOrder.findUnique({ where: { orderId: o2 } });
    ok(v1 > base.validUntil && +v1 === +v2, 'an interrupted renewal is finished without adding a second year');
    ok(done.failReason === '' && !!done.paymentId && (await db.payment.count({ where: { memberId: mr.id } })) === 1, 'the monitoring job finished it: one receipt');
    const o3 = await order(mr, 'renewal'); const codes = await Promise.all(Array.from({ length: 10 }, () => hook(o3)));
    ok(codes.every((c) => c === 200) && (await db.payment.count({ where: { memberId: mr.id } })) === 2, '10 notices at once: one more receipt only');
    // Cashfree's message never arrives
    const o4 = await order(mr, 'renewal'); await db.$executeRawUnsafe(`UPDATE MembershipOrder SET createdAt = ${Date.now() - 20 * 60e3} WHERE orderId = '${o4}'`);
    await fetch(`${B}/api/cron/monitor`, { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } });
    ok((await db.membershipOrder.findUnique({ where: { orderId: o4 } })).status === 'PAID', 'a payment whose notice was lost is found by the monitoring job');

    console.log('Two requests change one member at the same time');
    const ck = await login(ma.id); const mk = await br.newContext(); await mk.addCookies([{ name: 'becci_session', value: ck.split('=')[1], url: B }]); const w = await mk.newPage();
    await w.goto(`${B}/settings/communication`); const t1 = await capture(w, () => w.getByRole('button', { name: 'Save', exact: true }).click(), '');
    const png = readFileSync('public/icon-192.png', { flag: 'r' });
    let lost = 0; const N = 12;
    for (let i = 0; i < N; i++) {
      await db.member.update({ where: { id: ma.id }, data: { data: '{}' } });
      const fd = new FormData(); fd.set('file', new Blob([png], { type: 'image/png' }), 'a.png');
      await Promise.all([t1(ck, '\u0000', '\u0000').then((r) => r.text()), fetch(`${B}/api/profile-photo`, { method: 'POST', headers: { cookie: ck, origin: B }, body: fd })]);
      const d = JSON.parse((await db.member.findUnique({ where: { id: ma.id } })).data); if (!(d.reg?.consentRecord && d.bdp?.photo)) lost++;
    }
    ok(lost === 0, `settings + photo saved together ${N} times: ${lost} lost`);

    console.log('Email confirmation');
    const mail = (type, to) => { const d = process.env.EMAIL_CAPTURE_DIR; if (!d || !existsSync(d)) return []; return readdirSync(d).filter((f) => f.endsWith(`-${type}.json`)).map((f) => JSON.parse(readFileSync(`${d}/${f}`, 'utf8'))).filter((x) => x.to === to); };
    const addr = `p1.${Date.now()}@example.in`;
    await w.goto(`${B}/settings/email`); await w.getByRole('button', { name: 'Send code' }).click(); await w.getByLabel('Verification code').fill('1234'); await w.getByRole('button', { name: 'Confirm it is me' }).click();
    await w.fill('#email', addr); await w.getByRole('button', { name: 'Save', exact: true }).click(); await w.waitForURL('**/settings?done=email');
    let m1; for (let i = 0; i < 40 && !m1; i++) { m1 = mail('confirmEmail', addr)[0]; await sleep(150); }
    ok(!!m1, 'a confirmation link is sent to the new address');
    const link = (JSON.stringify(m1 || {}).match(/\/settings\/email\/confirm\?t=[\w.-]+/) || [''])[0];
    const signin = async () => { await db.otp.deleteMany({ where: { mobile: M(1) } }); const z = await (await br.newContext()).newPage(); await z.goto(`${B}/sign-in`); await z.fill('#mobile', M(1)); await z.getByRole('button', { name: 'Send code' }).click(); await z.waitForTimeout(1500); await z.context().close(); return mail('otp', addr).length; };
    ok((await signin()) === 0, 'an unconfirmed address never receives a sign-in code');
    const other = await br.newContext(); await other.addCookies([{ name: 'becci_session', value: (await login(mr.id)).split('=')[1], url: B }]); const z = await other.newPage(); await z.goto(B + link);
    ok(await z.getByText('This link does not work').isVisible(), 'the link is refused in another member\'s account');
    await w.goto(B + link); ok(!JSON.parse((await db.member.findUnique({ where: { id: ma.id } })).data).emailConfirmed, 'opening the link alone confirms nothing');
    await w.getByRole('button', { name: 'Yes, confirm this email' }).click(); await w.getByText('Email confirmed').waitFor();
    ok((await signin()) === 1, 'after confirming, the sign-in code also goes by email');

    console.log('Innovation Hub with 1,200 more members');
    await db.member.createMany({ data: Array.from({ length: 1200 }, (_, i) => ({ ...base, mobile: `60000${String(i).padStart(5, '0')}`, name: 'P1 Bulk' })) });
    ok((await fetch(`${B}/innovation-hub`, { headers: { cookie: ck } })).status === 200, 'the Hub opens');

    console.log('Backup and the single cron job');
    ok((await fetch(`${B}/api/cron/all`)).status === 403, 'refused without the secret');
    await db.jobRun.deleteMany({ where: { job: 'backup' } });
    const all = await (await fetch(`${B}/api/cron/all`, { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } })).json();
    ok(all.ran.backup === 200 && all.ran.monitor === 200, `first call runs what is due (${JSON.stringify(all.ran)})`);
    const again = await (await fetch(`${B}/api/cron/all`, { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } })).json();
    ok(!again.ran.backup && again.ran.monitor === 200, 'the next call runs monitoring only for jobs already done');
    const run = await db.jobRun.findFirst({ where: { job: 'backup', ok: true }, orderBy: { startedAt: 'desc' } });
    ok(/"uploads"/.test(run?.detail || ''), 'the backup includes uploaded files');
  } finally { await br.close(); await cleanup(); await db.$disconnect(); }
  console.log(fails ? `P1 REPAIRS: ${fails} FAILED` : 'P1 REPAIRS PASS'); process.exit(fails ? 1 : 0);
})().catch(async (e) => { console.error('FAIL', e); await cleanup().catch(() => {}); process.exit(1); });
