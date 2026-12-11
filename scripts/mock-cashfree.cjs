// Local stand-in for the Cashfree PG REST API (tests only), version 2025-01-01 response shapes.
// Usage: node scripts/mock-cashfree.cjs [port]
//   POST /pg/orders · GET /pg/orders/:id · GET /pg/orders/:id/payments   (x-client-id / x-client-secret checked)
//   GET  /pay?session=…[&outcome=fail]   hosted-checkout stand-in: marks the order PAID and redirects to return_url
//   POST /__paid/:orderId   mark PAID without a redirect (webhook tests) · GET /__orders → state
const http = require('http');
const port = Number(process.argv[2] || 4597);
const ID = 'TEST_APP_ID', SECRET = 'cf_test_secret';
const orders = {}; const bySession = {}; let seq = 5000;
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
