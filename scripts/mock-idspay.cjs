// Local stand-in for IDSPay (tests only). Serves the response shapes from the IDSPay technical documents for
// Company CIN and UDYAM Verification Basic, plus error, timeout and bad-credential cases keyed by number.
// Usage: node scripts/mock-idspay.cjs [port]   ·   GET /__calls → call log   ·   POST /__mode {"auth":"bad"|"ok"}
const http = require('http');
const port = Number(process.argv[2] || 4599);
const CREDS = { api_id: 'APID4239', api_key: 'test_key', token_id: 'test_token' };
let mode = { auth: 'ok' }; const calls = []; const sessions = {}; const byClient = {};
const ok = (data) => ({ status: { code: 200, type: 'success', message: 'Details fetched successfully.' }, message: 'Details fetched successfully.', data });
const err = (code, message) => ({ status: { code, type: 'error', message }, message, error: [] });
const CIN = {
  U94110TS2026NPL222589: ok({ client_id: 'corporate_cin_mock_0001', company_id: 'U94110TS2026NPL222589', company_type: 'Company', company_name: 'BHARAT ENTREPRENEURS CHAMBER TEST FOUNDATION',
    details: { company_info: { cin: 'U94110TS2026NPL222589', roc_code: 'RoC-Hyderabad', company_category: 'Company limited by guarantee', company_sub_category: 'Non-govt company', class_of_company: 'Private',
      date_of_incorporation: '2026-01-05', registered_address: '1-2-3, Begumpet, Hyderabad, Telangana 500016', company_status: 'Active', email_id: 'office@example.in', authorized_capital: '-', paid_up_capital: '-' },
      directors: [{ din_number: '01234567', director_name: 'A B', start_date: '2026-01-05', end_date: null }], charges: [] } }),
  U12345TS2026PTC123456: ok({ client_id: 'corporate_cin_mock_0002', company_name: 'SECOND TEST PRIVATE LIMITED', details: { company_info: { cin: 'U12345TS2026PTC123456', company_status: 'Active', class_of_company: 'Private', roc_code: 'RoC-Hyderabad' } } }),
  U00000TS2026NPL000204: ok({}),
};
const GST = {
  '36ABCDE1234F1Z5': { http_response_code: 200, result_code: 101, request_id: 'gst_mock_0001', result: { taxpayerDetails: { gstin: '36ABCDE1234F1Z5', lgnm: 'LAKSHMI MURTHY', tradeNam: 'LAKSHMI HANDLOOMS',
    sts: 'Active', ctb: 'Proprietorship', rgdt: '12/03/2019', dty: 'Regular', nba: ['Retail Business', 'Wholesale Business'], mbr: ['LAKSHMI MURTHY'] },
    business_places: { pradr: { adr: 'Shop 4, Main Road, Pochampally, Yadadri Bhuvanagiri, Telangana, 508284' } } } },
};
const UDYAM = {
  'UDYAM-AP-08-0000093': ok({ udyam_reg_no: 'UDYAM-AP-08-0000093', date_of_reg: '07/07/2020', gender: 'Male', dob: '', district_industries_center: 'KRISHNA', msme_dfo: 'HYDERABAD',
    profile: { enterprise_name: 'GOWRI TEST WORKS', enterprise_type: 'Micro', major_activity: 'Services', organization_type: 'Private Limited Company', social_category: 'OBC', date_of_incorporation: '20/08/2022', date_of_commencement: '' },
    branch_details: [], official_address: { flat: '57/4', premises: 'MAIN ROAD', village: 'PEDAPUDI', block: '', road: '', city: 'PEDAPUDI', state: 'ANDHRA PRADESH', pincode: '521333', district: 'KRISHNA', email: 'owner.test@example.in', mobile: '80*****003' },
    industry: [{ sno: '1', nic_code: '74909', activity_description: 'Other technical activities n.e.c.', activity: 'Services' }], enterprise_type_history: [], udyam_category: 'Udyam Registration Certificate' }),
  'UDYAM-TS-02-0000204': ok({ udyam_reg_no: 'UDYAM-TS-02-0000204' }),
};
http.createServer((req, res) => {
  const send = (code, body) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
  if (req.url === '/__calls') return send(200, calls);
  // Stand-in for the DigiLocker consent page: "signs in" and returns to the redirectUrl given to generateToken.
  if (req.url.startsWith('/api/v1/uat/srv2/v1/digilocker/start/')) {
    const u = new URL(req.url, `http://127.0.0.1:${port}`); const s = byClient[u.pathname.split('/').pop()];
    if (!s) return send(400, err(400, 'Unknown token'));
    s.done = u.searchParams.get('cancel') !== '1';
    res.writeHead(302, { location: s.redirectUrl }); return res.end();
  }
  let raw = ''; req.on('data', (c) => (raw += c)); req.on('end', () => {
    const b = JSON.parse(raw || '{}');
    if (req.url === '/__mode') { mode = { ...mode, ...b }; return send(200, mode); }
    if (req.url === '/api/v1/uat/srv2/validation/digilocker-digital-kyc') {
      calls.push({ service: 'digilocker', n: b.methodName, logoUrl: b.logoUrl, redirectUrl: b.redirectUrl, at: Date.now() });
      if (mode.auth === 'bad' || b.api_key !== CREDS.api_key) return send(401, err(401, 'Invalid API credentials'));
      if (b.methodName === 'generateToken') {
        if (!b.redirectUrl || !b.logoUrl) return send(400, err(400, 'redirectUrl and logoUrl are required'));
        // Production refused other return addresses with 422 on 2026-12-08; the mock holds the code to the registered one.
        if (!/\/register\/digilocker\/return$/.test(b.redirectUrl)) return send(200, err(422, 'redirectUrl not registered'));
        const id = `e6da94f1-0000-4000-8000-${String(Object.keys(sessions).length + 1).padStart(12, '0')}`, token = `tok${Date.now()}`;
        sessions[token] = { id, redirectUrl: b.redirectUrl, done: false }; byClient[id] = sessions[token];
        return send(200, { status: { code: 200, type: 'success', message: 'Digilocker Digital KYC Token generated successfully.' }, message: 'Digilocker Digital KYC Token generated successfully.',
          data: { client_id: id, token, url: `http://127.0.0.1:${port}/api/v1/uat/srv2/v1/digilocker/start/${id}`, expiry_seconds: 1800 } });
      }
      if (b.methodName === 'fetchDetails') {
        const s = byClient[b.client_id];
        if (!s || !s.done) return send(200, err(422, 'KYC not completed'));
        // Shape of the real production fetchDetails response (2026-12-08); every value here is dummy.
        return send(200, { status: { code: 200, type: 'success', message: 'Digilocker URL generated successfully.' }, message: 'Success', status_code: 200, success: true, message_code: 'success',
          data: { client_id: b.client_id, digilocker_metadata: { name: 'Lakshmi Devi Murthy', gender: 'F', dob: '05-08-1990' },
            aadhaar_xml_data: { full_name: 'Lakshmi Devi Murthy', care_of: 'D/O: Rama Murthy', dob: '05-08-1990', zip: '501359', profile_image: 'BASE64PHOTO', gender: 'F', masked_aadhaar: 'xxxxxxxx6198',
              full_address: 'D/O: Rama Murthy, Khanapur, K.v. Rangareddy, Telangana, 501359',
              address: { country: 'India', dist: 'K.v. Rangareddy', state: 'Telangana', po: 'Khanapur', subdist: 'Talakondapalle', vtc: 'Khanapur' } },
            xml_url: null } });
      }
      return send(400, err(400, 'Unknown methodName'));
    }
    const service = req.url.endsWith('/verify/company-cin') ? 'cin' : req.url.endsWith('/srv2/validation/kyb/udyam/basic') ? 'udyam' : req.url.endsWith('/srv2/validation/kyb/gst-advance') ? 'gst' : null;
    if (!req.url.startsWith('/api/v1/uat/') || !service) return send(404, err(404, 'Not found'));
    const n = service === 'cin' ? b.cin : service === 'gst' ? b.gstin : b.udyam_registration_no;
    calls.push({ service, n, at: Date.now(), https: false });
    if (mode.auth === 'bad' || b.api_id !== CREDS.api_id || b.api_key !== CREDS.api_key || b.token_id !== CREDS.token_id) return send(401, err(401, 'Invalid API credentials'));
    if (/500$/.test(n)) return send(500, err(500, 'An unexpected error occurred'));
    if (/504$/.test(n)) return setTimeout(() => send(200, ok({})), 10_000);
    if (service === 'gst') return GST[n] ? setTimeout(() => send(200, GST[n]), 300) : send(200, { http_response_code: 404, result_code: 102, request_id: 'gst_mock_nf', result: null });
    const table = service === 'cin' ? CIN : UDYAM;
    if (table[n]) return setTimeout(() => send(200, table[n]), 300);
    return send(200, err(404, 'No record found for the given number'));
  });
}).listen(port, '127.0.0.1', () => console.log(`mock idspay on ${port}`));
