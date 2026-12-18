// Local mock of the GroMo IndiaSales agency API (staging contract), for e2e only.
// Usage: GROMO_MOCK_API_KEY=.. GROMO_MOCK_ENC_KEY=<32 chars> node scripts/mock-gromo.cjs   (port 4598)
// Validates x-api-key and decrypts phoneNumber/reportingTo exactly as staging does. Phones ending 09 → 400 "already exists" (as staging).
const http = require('http'), crypto = require('crypto');
const KEY = process.env.GROMO_MOCK_API_KEY || 'mock-api-key', ENC = process.env.GROMO_MOCK_ENC_KEY || 'm'.repeat(32);
const users = new Map(), calls = [];
const dec = (v, iv) => {
  const d = crypto.createDecipheriv('aes-256-cbc', Buffer.from(ENC, 'utf8'), Buffer.from(iv, 'utf8'));
  return JSON.parse(Buffer.concat([d.update(Buffer.from(decodeURIComponent(v), 'base64')), d.final()]).toString('utf8'));
};
const send = (res, s, j) => { res.writeHead(s, { 'content-type': 'application/json' }); res.end(JSON.stringify(j)); };
http.createServer((req, res) => {
  if (req.url === '/__calls') return send(res, 200, calls);
  if (req.method === 'GET' && !req.url.startsWith('/__')) { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<!doctype html><title>IndiaSales mock</title><h1>IndiaSales mock</h1><p id=path>' + req.url + '</p>'); }
  if (req.url === '/__reset') { users.clear(); calls.length = 0; return send(res, 200, {}); }
  let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => {
    if (req.headers['x-api-key'] !== KEY) return send(res, 401, { msg: 'Unauthorized', success: false, data: {} });
    let j; try { j = JSON.parse(b); } catch { return send(res, 400, { msg: ['invalid json'], success: false }); }
    if (typeof j.phoneNumber !== 'string' || typeof j.iv !== 'string' || j.iv.length !== 16) return send(res, 400, { msg: ['phoneNumber must be a string'], success: false });
    let phone, rep;
    try { phone = dec(j.phoneNumber, j.iv); if (j.reportingTo !== undefined) rep = dec(j.reportingTo, j.iv); } catch { return send(res, 403, { msg: 'Decryption failed due to invalid input', success: false, data: {} }); }
    const n = req.url.endsWith('/createAndLogin') ? 'createAndLogin' : req.url.endsWith('/transfer-token') ? 'transfer-token' : '';
    calls.push({ n, phone, rep, name: j.personalDetails?.name, rawPhoneField: j.phoneNumber });
    if (n === 'transfer-token') {
      if (!users.has(phone)) return send(res, 403, { msg: 'User not found', success: false, data: {} });
      return send(res, 200, { success: true, msg: 'ok', data: { accessToken: 'tok-' + crypto.randomBytes(6).toString('hex') } });
    }
    if (n === 'createAndLogin') {
      if (!j.personalDetails?.name || typeof j.reportingTo !== 'string') return send(res, 400, { msg: ['name is required'], success: false });
      if (phone.endsWith('09')) return send(res, 400, { msg: 'A User with this Phone No / Email already exists', success: false, data: {} });
      users.set(phone, 'u' + users.size);
      return send(res, 200, { success: true, msg: 'ok', data: { tokenType: 'transfer_token', expiredIn: '3600 seconds', userId: users.get(phone), accessToken: 'tok-' + crypto.randomBytes(6).toString('hex') } });
    }
    send(res, 404, { msg: 'not found', success: false });
  });
}).listen(4598, '127.0.0.1', () => console.log('mock-gromo on 4598'));
