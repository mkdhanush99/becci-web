# Cashfree Secure ID — CIN and DigiLocker

CIN lookups and DigiLocker KYC run on Cashfree Secure ID when its keys are set. Udyam stays on IDSPay
(`docs/IDSPAY_CIN_UDYAM_INTEGRATION.md`). Without the Cashfree keys, CIN and DigiLocker fall back to IDSPay unchanged.

## 1. Configuration (hPanel environment variables — server only)

```
CASHFREE_SECUREID_CLIENT_ID=<Secure ID client id>
CASHFREE_SECUREID_CLIENT_SECRET=<Secure ID client secret>
CASHFREE_SECUREID_PUBLIC_KEY=<PEM from Secure ID dashboard → Developers → Two-Factor Authentication → Public Key; newlines may be written as \n>
# optional
CASHFREE_SECUREID_ENV=sandbox          # omit for production (https://api.cashfree.com/verification)
CASHFREE_SECUREID_TIMEOUT_MS=20000
VERIFY_PROVIDER_CIN=cashfree|idspay    # force a provider per service
VERIFY_PROVIDER_DIGILOCKER=cashfree|idspay
CASHFREE_SECUREID_BASE_URL             # tests only (https, or http to localhost)
```

Production calls need two-factor authentication: either the public key above (header `X-Cf-Signature` =
base64 RSA-OAEP-SHA1 of `clientId.unixSeconds`, generated per call) or the server's egress IPv4 in the IP whitelist.
Without either, Cashfree answers `403 ip_validation_failed`.

Values are read only in `src/lib/cashfree-verification.ts`; never sent to the browser, stored or logged
(`safeProviderMessage` masks them).

## 2. Calls (x-api-version 2024-12-01)

| Use | Call |
|---|---|
| CIN | `POST /cin {verification_id, cin}` → mapped to the existing CIN shape (company name, status, incorporation date, email, directors' DIN, name, designation). Director DOB and address are dropped. |
| DigiLocker start | `POST /digilocker {verification_id, document_requested:["AADHAAR"], redirect_url}` → consent `url` (10 min) |
| DigiLocker status | `GET /digilocker?verification_id=` — anything but `AUTHENTICATED` fails the return (`?dl=fetch`) |
| DigiLocker Aadhaar | `GET /digilocker/document/AADHAAR?verification_id=` → name, dob, gender, care_of, address. `uid` and `photo_link` are never read further or stored. |

API usage rows are labelled `cashfree`; daily limits count both providers.

## 3. Tests

`scripts/mock-cashfree.cjs` serves the Secure ID routes (client `TEST_SECUREID`). `scripts/e2e-cashfree-verification.cjs`
covers consent denied, KYC success with tick, no Aadhaar number or photo stored, CIN verified / not verified, and the
signature header (`EXPECT_SIGNATURE=1`).
