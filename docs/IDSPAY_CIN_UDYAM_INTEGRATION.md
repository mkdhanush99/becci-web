# IDSPay CIN and Udyam verification

Self-service lookups of a company CIN or an Udyam Registration Number with the issuing register, through IDSPay.
Member page: `/verification/check` (linked from `/verification`). A lookup shows what the register holds. It does
**not** add a Passport badge — badges still come only from an officer-approved verification request (`docs/BECCI_VERIFICATION.md`).

## 1. Sources

| Service | Document | Endpoint (POST) | Request body |
|---|---|---|---|
| Udyam | IDSPay "UDYAM Verification Basic" v1.0 (uploaded `ServiceDocumentation_1.pdf`) | `/srv2/validation/kyb/udyam/basic` | `api_id`, `api_key`, `token_id`, `udyam_registration_no` |
| CIN | IDSPay "Company CIN Verification" v1.0 — used for `src/lib/idspay.ts` in commit 091b87c (2026-11-17), Postman request "Company CIN" in `docs/postman/BECCI-IDSpay.postman_collection.json` | `/verify/company-cin` | `api_id`, `api_key`, `token_id`, `cin` |

None of the three PDFs uploaded with this task is the CIN document (they are Udyam Basic, DigiLocker Digital KYC and
GST Advance Srv2). The CIN request and response mapping are unchanged from the earlier integration. If the CIN
document has been revised, send it and the mapping will be checked against it.

Both documents: base URL `https://javabackend.idspay.in/api/v1/uat` (UAT) or `/api/v1/prod` (production); `Content-Type: application/json`;
credentials travel in the JSON body (no auth header); success = `status.code 200` and `status.type "success"` with the record in `data`.
The Udyam document lists one error: HTTP 500 `UNKNOWN_ERROR` with `{status:{code:500,type:"error",message}, message, error:[]}`.
Both services use the same `api_id` / `api_key` / `token_id`.

## 2. Configuration (environment variables — server only)

```
IDSPAY_API_ID=APID4239
IDSPAY_API_KEY=<from IDSPay dashboard>
IDSPAY_TOKEN_ID=<from IDSPay dashboard>
IDSPAY_ENV=prod            # omit for UAT
# optional
IDSPAY_TIMEOUT_MS=20000    # provider timeout (default 20 s)
IDSPAY_CIN_API_KEY / IDSPAY_UDYAM_API_KEY / IDSPAY_CIN_TOKEN_ID / IDSPAY_UDYAM_TOKEN_ID   # per-service overrides, only if IDSPay issues separate keys
IDSPAY_BASE_URL            # tests only: point at scripts/mock-idspay.cjs. Must be https, or http to 127.0.0.1/localhost
```

The values are read only in `src/lib/idspay.ts` (server). They are never sent to the browser, returned by an API, written to
the database or logged. Without `IDSPAY_API_ID`/`IDSPAY_API_KEY` a check returns `not_configured` (HTTP 503) and nothing is called.

## 3. Code

| File | Role |
|---|---|
| `src/lib/idspay.ts` | IDSPay HTTP client (existing). Adds: transport status, provider transaction reference, `IDSPAY_TIMEOUT_MS`, `IDSPAY_BASE_URL` (https only). |
| `src/lib/verification-services/core.ts` | Validation, duplicate prevention, limits, outcome classification, history record. |
| `src/lib/verification-services/cinVerificationService.ts` | `cinVerificationService.verify(cin, actor)` |
| `src/lib/verification-services/udyamVerificationService.ts` | `udyamVerificationService.verify(udyam, actor)` |
| `src/app/api/verification/cin/route.ts`, `udyam/route.ts`, `handler.ts` | `POST /api/verification/cin`, `POST /api/verification/udyam` |
| `src/app/(member)/verification/check/` | Two-tab dashboard (CIN / Udyam), result card, recent checks |
| `prisma/schema.prisma` → `VerificationHistory` | History table |
| `scripts/mock-idspay.cjs`, `scripts/e2e-registration-check.cjs` | Mock provider and tests |

The existing admin lookup (`/admin/verify`), applicant lookup (`/api/verify`) and officer verification requests are unchanged.

## 4. API

Signed-in accounts only (session cookie). JSON only. Same-origin only.

```
POST /api/verification/cin      {"cin": "U94110TS2026NPL222589"}
POST /api/verification/udyam    {"udyam": "UDYAM-TS-02-0012345"}
```

Udyam input is normalised (`udyam ts 02 0012345` → `UDYAM-TS-02-0012345`). Formats: CIN `^[LU]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}$`, Udyam `^UDYAM-[A-Z]{2}-\d{2}-\d{7}$`.

Response (every case):

```json
{
  "type": "cin",
  "status": "verified",
  "verified": true,
  "number": "U94110TS2026NPL222589",
  "name": "EXAMPLE FOUNDATION",
  "fields": [["CIN","U94110TS2026NPL222589"],["Company name","EXAMPLE FOUNDATION"],["Company status","Active"],["Registration date","2026-01-05"],
             ["Company category","Company limited by guarantee · Non-govt company"],["Company class","Private"],["Registered office address","…"],["ROC","RoC-Hyderabad"]],
  "ref": "corporate_cin_…",
  "cached": false,
  "checkedAt": "2026-12-08T10:00:00.000Z",
  "message": "Record found with the issuing register.",
  "historyId": "…"
}
```

| `status` | HTTP | Meaning |
|---|---|---|
| `verified` | 200 | The register returned the record. `fields` holds only fields the provider returned. |
| `not_verified` | 200 | The provider answered with a 4xx code — no record for this number. |
| `inconclusive` | 200 | The provider said success but the record could not be read. **Not** a verification. |
| `invalid_input` | 400 | Missing, empty or wrongly formatted number. No provider call. |
| `auth_error` | 502 | Provider rejected the credentials (401/403). No result. |
| `provider_error` | 502 | Provider 5xx or unreadable response. No result. |
| `timeout` | 504 | No answer within `IDSPAY_TIMEOUT_MS`. No result. |
| `not_configured` | 503 | Credentials not set on the server. No call. |
| `rate_limited` | 429 | 15 provider calls per member per 24 h (100 for staff). |
| — | 401 / 403 / 415 | Signed out / cross-site / not JSON. |

The page labels only `verified` and `not_verified` as results. Every other status says "This is not a verification result".

Fields shown — CIN: CIN, Company name, Company status, Registration date, Company category, Company class, Registered office address, ROC.
Udyam: Udyam Registration Number, Enterprise name, Organisation type, Enterprise type, Major activity, Registration date, Business address, District, State.
The CIN response has no separate state field, so State is not shown for CIN. Never mapped: contact email and mobile, gender, date of birth, social category, directors' details.

## 5. Duplicate calls and cost

- A `verified` result for the same number in the last 30 days is reused (`cached: true`), with no provider call or charge.
- Identical requests that arrive while a call is running share that call.
- Invalid input never reaches the provider.

## 6. Database — `VerificationHistory`

| Column | Notes |
|---|---|
| `id` | cuid |
| `type` | `cin` \| `udyam` |
| `number` | normalised registration number |
| `status` | outcome (table above, except `rate_limited`) |
| `name` | company / enterprise name (verified only) |
| `providerRef` | provider transaction reference when returned (`data.client_id`, `request_id`) |
| `fields` | JSON of the displayed public fields (verified only) |
| `httpStatus` | provider status code |
| `memberId` | who ran the check |
| `cached` | reused earlier result |
| `createdAt` | verification timestamp |

Migration: `prisma db push` (run by `scripts/prepare-db.mjs` before every build, locally and on Hostinger), as for every other table in this project. Raw provider responses are not stored.

## 7. Tests

```
node scripts/mock-idspay.cjs 4599 &
IDSPAY_BASE_URL=http://127.0.0.1:4599/api/v1 IDSPAY_API_ID=APID4239 IDSPAY_API_KEY=test_key IDSPAY_TOKEN_ID=test_token IDSPAY_TIMEOUT_MS=3000 \
  ALLOW_TEST_OTP=true EMAIL_TRANSPORT=capture SMS_TRANSPORT=capture npm start &
node scripts/e2e-registration-check.cjs <outdir>
```

Covers: signed out, missing parameter, empty and malformed CIN/Udyam, non-JSON, valid CIN, sparse CIN record (only returned fields shown),
valid Udyam (normalised input), unknown CIN/Udyam, success without a readable record, provider 500, timeout, invalid credentials,
30-day reuse, concurrent de-duplication, no credential or personal data in responses or history, and the UI at 1440 and 390 px.
`node src/lib/idspay.ts` still runs the mapping self-checks.

The mock serves the documented response shapes. The real "no record" response is not in either document. The mock answers
`status.code 404`, and any 4xx provider code is treated as `not_verified`. Confirm this with one real call to an unknown number in UAT.

## 8. Deployment

1. hPanel → member.becci.in → Node.js → Environment variables: set `IDSPAY_API_ID`, `IDSPAY_API_KEY`, `IDSPAY_TOKEN_ID` and `IDSPAY_ENV=prod` (the existing admin lookup already uses these names). Do not set `IDSPAY_BASE_URL` in production.
2. Deploy as usual. The build's `prepare-db` creates the `VerificationHistory` table.
3. Smoke test: sign in → `/verification/check` → one known CIN and one known Udyam number.

## 9. DigiLocker KYC (last step of the member journey)

Source: IDSPay "Digi Locker Digital KYC" v1.0 (uploaded `ServiceDocumentation.pdf`) and the IDSPay API dashboard.
Endpoint `POST {base}/srv2/validation/digilocker-digital-kyc`, one body per method:

| Method | Body (besides api_id, api_key, token_id) | Response `data` |
|---|---|---|
| `generateToken` | `methodName`, `redirectUrl` (required), `logoUrl` (required), `aadhaar_number` (optional — BECCI never sends it) | `client_id`, `token`, `url`, `expiry_seconds` |
| `fetchDetails` | `methodName`, `client_id` | `data.digilocker_metadata {name, gender, dob}` and `data.aadhaar_xml_data {full_name, care_of, dob, zip, gender, masked_aadhaar, profile_image, full_address, address {country, dist, state, po, subdist, vtc}}` — confirmed with a real production call on 2026-12-08 |

This replaces the earlier `/srv2/validation/unified-digital-kyc` (`generateUrl` / `transactionId`) calls in `/join` and `/app/kyc`.

Registration asks only name, mobile and email. DigiLocker is the last step, after profession, details and digital presence:
`/onboarding/verify` → "Aadhaar (KYC)", consent required, can be done later.
1. `startOnboardingKyc` → `generateToken` with `redirectUrl = <NEXT_PUBLIC_SITE_URL>/onboarding/verify/digilocker` and
   `logoUrl = <NEXT_PUBLIC_SITE_URL>/brand/becci-logo-navy.png`. `client_id` is kept in an httpOnly cookie for `expiry_seconds`. The browser goes to `data.url`.
2. The person signs in to DigiLocker and is sent back to `/onboarding/verify/digilocker`.
3. `fetchDetails(client_id)` is called once on the server. Saved on the member (private): parent's name (care of), date of birth,
   gender, house/street, landmark, city, PIN, district (matched to the list, e.g. "K.v. Rangareddy" → "Rangareddy"), state, and
   `reg.kyc = {verified, at, via: "digilocker"}`. The name is not changed. The Aadhaar number, photo and XML are never mapped, sent to the browser or stored.
4. The page shows "Aadhaar verified". The same page holds the community declaration + certificate and, for business owners, KYB (Udyam, GSTIN, CIN).

Limits: 5 starts per member per hour, 10 per day. Each call is logged to `ApiUsage` (endpoint `digilocker-token` / `digilocker-fetch`) without personal data.

Real production `generateToken` response (2026-12-08): `data.url` = `https://javabackend.idspay.in/api/v1/prod/srv2/v1/digilocker/start/<client_id>`.
It already identifies the session, so it is used exactly as returned and `token` is not used.
`NEXT_PUBLIC_SITE_URL` must be `https://member.becci.in` in production so `redirectUrl` and `logoUrl` are public HTTPS URLs.

Test: `node scripts/e2e-digilocker.cjs <outdir>` (mock provider, as in §7).
