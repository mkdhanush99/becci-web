// Local stand-in for the Cashfree PG REST API (tests only), version 2025-01-01 response shapes.
// Usage: node scripts/mock-cashfree.cjs [port]
//   POST /pg/orders · GET /pg/orders/:id · GET /pg/orders/:id/payments   (x-client-id / x-client-secret checked)
//   GET  /pay?session=…[&outcome=fail]   hosted-checkout stand-in: marks the order PAID and redirects to return_url
//   POST /__paid/:orderId   mark PAID without a redirect (webhook tests) · GET /__orders → state
//   Secure ID: POST /verification/cin · POST|GET /verification/digilocker · GET /verification/digilocker/document/AADHAAR
//   GET /__dl?vid=…[&outcome=deny]  DigiLocker consent stand-in → redirect_url?verification_id=… · GET /__sid → calls
const http = require('http');
const port = Number(process.argv[2] || 4597);
const ID = 'TEST_APP_ID', SECRET = 'cf_test_secret';
const orders = {}; const bySession = {}; let seq = 5000;
const SID = 'TEST_SECUREID', SID_SECRET = 'cf_sid_test_secret'; const dl = {}; const sidCalls = [];
const send = (res, code, body, headers = {}) => { res.writeHead(code, { 'content-type': 'application/json', ...headers }); res.end(JSON.stringify(body)); };
const view = (o) => ({ cf_order_id: o.cf_order_id, order_id: o.order_id, order_amount: o.order_amount, order_currency: 'INR', order_status: o.status, payment_session_id: o.session, order_meta: { return_url: o.return_url } });
http.createServer((req, res) => {
  let raw = ''; req.on('data', (c) => (raw += c)); req.on('end', () => {
    const u = new URL(req.url, `http://127.0.0.1:${port}`);
    if (u.pathname === '/__orders') return send(res, 200, orders);
    let m;
    if (req.method === 'POST' && (m = u.pathname.match(/^\/__paid\/(.+)$/))) { const o = orders[decodeURIComponent(m[1])]; if (!o) return send(res, 404, {}); o.status = 'PAID'; o.payment = { cf_payment_id: ++seq, payment_status: 'SUCCESS', payment_group: 'upi' }; return send(res, 200, view(o)); }
    if (u.pathname === '/pay') {
      const o = bySession[u.searchParams.get('session')]; if (!o) return send(res, 404, { message: 'session not found' });
      if (u.searchParams.get('outcome') !== 'fail') { o.status = 'PAID'; o.payment = { cf_payment_id: ++seq, payment_status: 'SUCCESS', payment_group: 'upi' }; }
      const back = new URL(o.return_url); back.searchParams.set('order_id', o.order_id);
      res.writeHead(302, { location: back.toString() }); return res.end();
    }
    // ---- Secure ID (verification) stand-in: CIN + DigiLocker, x-api-version 2024-12-01 ----
    if (u.pathname === '/__dl') { // DigiLocker consent page stand-in: ?vid=…[&outcome=deny]
      const v = dl[u.searchParams.get('vid')]; if (!v) return send(res, 404, {});
      v.status = u.searchParams.get('outcome') === 'deny' ? 'CONSENT_DENIED' : 'AUTHENTICATED';
      const back = new URL(v.redirect_url); back.searchParams.set('verification_id', v.verification_id);
      res.writeHead(302, { location: back.toString() }); return res.end();
    }
    if (u.pathname === '/__sid') return send(res, 200, { calls: sidCalls, dl });
    if (u.pathname.startsWith('/verification/')) {
      sidCalls.push({ method: req.method, path: u.pathname, query: u.search, body: raw ? JSON.parse(raw) : null, sig: !!req.headers['x-cf-signature'], version: req.headers['x-api-version'] });
      if (req.headers['x-client-id'] !== SID || req.headers['x-client-secret'] !== SID_SECRET) return send(res, 401, { message: 'authentication Failed', code: 'authentication_error', type: 'authentication_error' });
      if (req.headers['x-api-version'] !== '2024-12-01') return send(res, 400, { message: 'x-api-version invalid', code: 'x-api-version_invalid', type: 'validation_error' });
      const b = raw ? JSON.parse(raw) : {};
      if (req.method === 'POST' && u.pathname === '/verification/cin') {
        if (b.cin === 'U94110TS2026NPL222589') return send(res, 200, { verification_id: b.verification_id, reference_id: ++seq, status: 'VALID', cin: b.cin, company_name: 'BECCI TEST FOUNDATION', registration_number: 222589, incorporation_date: '2026-01-01', cin_status: 'ACTIVE', email: 'office@example.in', incorporation_country: 'India',
          director_details: [{ dob: '1980-01-01', designation: 'Director', address: 'Private home address', din: '01234567', name: 'ASHA RAO' }] });
        return send(res, 200, { verification_id: b.verification_id, reference_id: ++seq, status: 'INVALID', cin: b.cin });
      }
      if (req.method === 'POST' && u.pathname === '/verification/digilocker') {
        if (!b.verification_id || !Array.isArray(b.document_requested)) return send(res, 400, { message: 'verification_id is missing', code: 'verification_id_missing', type: 'validation_error' });
        const v = { verification_id: b.verification_id, reference_id: ++seq, status: 'PENDING', redirect_url: b.redirect_url };
        dl[v.verification_id] = v;
        return send(res, 200, { ...v, url: `http://127.0.0.1:${port}/__dl?vid=${encodeURIComponent(v.verification_id)}`, document_requested: b.document_requested });
      }
      const vid = u.searchParams.get('verification_id'), v = dl[vid];
      if (req.method === 'GET' && u.pathname === '/verification/digilocker') {
        if (!v) return send(res, 404, { message: 'verification_id not found', code: 'verification_id_not_found', type: 'validation_error' });
        return send(res, 200, { verification_id: vid, reference_id: v.reference_id, status: v.status, document_requested: ['AADHAAR'], document_consent: v.status === 'AUTHENTICATED' ? ['AADHAAR'] : [], user_details: { name: 'Lakshmi Devi Murthy', dob: '05-08-1990', gender: 'F', eaadhaar: 'Y', mobile: '9876500011' } });
      }
      if (req.method === 'GET' && u.pathname === '/verification/digilocker/document/AADHAAR') {
        if (!v || v.status !== 'AUTHENTICATED') return send(res, 400, { message: 'consent not given', code: 'consent_not_given', type: 'validation_error' });
        return send(res, 200, { verification_id: vid, reference_id: v.reference_id, uid: 'xxxxxxxx6198', name: 'Lakshmi Devi Murthy', dob: '05-08-1990', gender: 'F', care_of: 'D/O: Rama Murthy', photo_link: 'BASE64PHOTO',
          split_address: { country: 'India', dist: 'K.v. Rangareddy', house: '', landmark: '', pincode: '501359', po: 'Khanapur', state: 'Telangana', street: '', subdist: 'Talakondapalle', vtc: 'Khanapur' } });
      }
      return send(res, 404, { message: 'not found', code: 'not_found' });
    }
    if (!u.pathname.startsWith('/pg/')) return send(res, 404, {});
    if (req.headers['x-client-id'] !== ID || req.headers['x-client-secret'] !== SECRET) return send(res, 401, { message: 'authentication Failed', code: 'request_failed', type: 'authentication_error' });
    if (req.method === 'POST' && u.pathname === '/pg/orders') {
      const b = JSON.parse(raw || '{}');
      if (!b.order_id || !(b.order_amount >= 1) || !b.customer_details?.customer_phone) return send(res, 400, { message: 'bad request', code: 'order_amount_invalid', type: 'invalid_request_error' });
      if (orders[b.order_id]) return send(res, 409, { message: 'order already exists', code: 'order_already_exists', type: 'invalid_request_error' });
      const o = { order_id: b.order_id, order_amount: b.order_amount, cf_order_id: ++seq, status: 'ACTIVE', session: `session_${seq}_${Math.random().toString(36).slice(2)}`, return_url: b.order_meta?.return_url, customer: b.customer_details };
      orders[o.order_id] = o; bySession[o.session] = o; return send(res, 200, view(o));
    }
    if (req.method === 'GET' && (m = u.pathname.match(/^\/pg\/orders\/([^/]+)\/payments$/))) { const o = orders[decodeURIComponent(m[1])]; if (!o) return send(res, 404, { code: 'order_not_found' }); return send(res, 200, o.payment ? [o.payment] : []); }
    if (req.method === 'GET' && (m = u.pathname.match(/^\/pg\/orders\/([^/]+)$/))) { const o = orders[decodeURIComponent(m[1])]; if (!o) return send(res, 404, { code: 'order_not_found' }); return send(res, 200, view(o)); }
    send(res, 404, {});
  });
}).listen(port, '127.0.0.1', () => console.log(`mock cashfree on ${port}`));
