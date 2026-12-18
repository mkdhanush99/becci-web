# SMS OTP configuration: BECCI

## Current state

- **Adapter:** `src/lib/sms.ts`. The provider is picked by `SMS_PROVIDER`; every provider implements `(mobile, code) => Promise<void>`. Adding a provider is one function plus one map entry. Authentication code does not change.
- **Primary provider: `fast2sms`** (DLT route, BECCI DLT header and templates approved). Request code: `src/lib/sms-fast2sms.ts` (POST `https://www.fast2sms.com/dev/bulkV2`, key in the `authorization` header, `route: "dlt"`, 15 s timeout, numeric error code only in errors). Unit test: `npm run test:sms`.
  - `SMS_DLT_TEMPLATE_ID_OTP` / `SMS_DLT_TEMPLATE_ID_INVITE` hold the **Message ID shown in Fast2SMS → DLT Manager**, not the 19-digit TRAI template id. OTP template: one `{#var#}` (the code). Invite template: two `{#var#}` (inviter name, link).
- **Approved DLT templates (Airtel DLT, header `BECCII`, registered 11 Dec 2026):**

  | Template | DLT template id | Type | Variable | Env (Fast2SMS Message ID) |
  |---|---|---|---|---|
  | BECCI Login OTP | 1077183060033552713 | Transactional | `{#num#}` OTP | `SMS_DLT_TEMPLATE_ID_OTP` |
  | BECCI Application Received | 1077378250030993451 | Service Implicit | `{#alp#}` application ref, sent without separators | `SMS_DLT_TEMPLATE_ID_APP_RECEIVED` |

  `SMS_SENDER_ID` must be `BECCII` (the registered header). The OTP text says "valid for 5 minutes"; the app's `OTP_TTL` is 5 minutes to match (`src/lib/auth.ts`).
- **Providers in code:**
  - `blacksms` (legacy) (live on the preview since 1 Dec 2026, sender id `893`; the user confirmed a received OTP);
  - `msg91` (DLT flow API);
  - `fast2sms` (DLT route).
- **Failure behaviour:**
  - If a provider fails, the member sees "Could not send OTP right now". The code and the provider response body are never logged.
  - In production with no provider configured, the app refuses to issue codes rather than dropping them silently.
- **Fallback:** "Email me the code instead" on `/verify-otp` (Resend), when an email is saved on the account.

## Failover routing

`SMS_PROVIDER` takes an ordered list. Each provider is tried until one accepts the OTP. The Fast2SMS message IDs are OTP `238432` and Application Received `238431`.

- **PE-TM chain verified 12 Dec 2026:** a Fast2SMS DLT test OTP (template 238432, header `BECCII`, entity 1001138213575741076) was delivered to the test handset. Fast2SMS DLT Manager shows the entity, header and both templates as Approved.
- **Set now (12 Dec 2026, BlackSMS removed):** `SMS_PROVIDER=fast2sms`, `SMS_API_KEY` = the Fast2SMS API key, `SMS_SENDER_ID=BECCII`, `SMS_DLT_TEMPLATE_ID_OTP=238432`, `SMS_DLT_TEMPLATE_ID_APP_RECEIVED=238431`. Without the template id Fast2SMS refuses to send, and with `blacksms` in the list the OTP silently went out through BlackSMS instead.
- **Before 12 Dec 2026:** `SMS_PROVIDER=blacksms,fast2sms`, while the PE-TM binding was pending.
- **Credentials:** `FAST2SMS_API_KEY`, `FAST2SMS_SENDER_ID=BECCII`, `BLACKSMS_API_KEY`, `BLACKSMS_SENDER_ID`. Each provider falls back to `SMS_API_KEY` / `SMS_SENDER_ID`.
- **Limit:** failover only covers API errors. Fast2SMS accepts a message and reports operator rejection later (for example 11 Dec 2026: `PE_TM_Hash is not valid/ not available / Blank`), so do not put Fast2SMS first until a test SMS is delivered.
- **Invite and application SMS:** these use Fast2SMS whenever it is in the list.

## India: DLT requirements (TRAI TCCCPR 2018)

1. **Principal Entity (PE) registration** for BECCI on a DLT portal (Jio, Vilpower, Airtel, Videocon, Tata). This needs company documents (CIN `U94110TS2026NPL222589`, PAN, authorisation letter).
2. **Header (sender ID)** registration: 6 letters, e.g. `BECCIN`, category *Transactional / Service-Implicit*.
3. **Content template** registration (OTP category). Suggested text: `{#var#} is your BECCI verification code. It is valid for 10 minutes. Do not share it with anyone. - BECCI`.
4. Link the header and template to the provider account, then set the template id in env.
5. **Consent:** OTPs are service-implicit, so no extra consent is needed. Promotional SMS would need explicit consent and a separate header.

**Current provider:** BlackSMS was described as a temporary, pre-DLT route. Before public launch, register on DLT and move to a DLT-compliant provider.

## Recommendation

- **MSG91** (Indian, DLT-native, OTP flow API, delivery reports by webhook) or **Fast2SMS** (DLT route).
- Twilio needs the same DLT registration and is costlier for India.
- **Do not buy or activate anything without BECCI's approval.**

## Environment variables

| Variable | blacksms | msg91 | fast2sms |
|---|---|---|---|
| `SMS_PROVIDER` | `blacksms` | `msg91` | `fast2sms` |
| `SMS_API_KEY` | ✔ | ✔ (authkey) | ✔ |
| `SMS_SENDER_ID` | ✔ (`893`) | – | ✔ (DLT header) |
| `SMS_DLT_TEMPLATE_ID_OTP` | – | ✔ (flow/template id) | ✔ (DLT Manager Message ID) |
| `SMS_DLT_TEMPLATE_ID_INVITE` | – | ✔ | ✔ (DLT Manager Message ID) |
| `SMS_DLT_TEMPLATE_ID_APP_RECEIVED` | – | – | ✔ (DLT Manager Message ID) |
| `SMS_OTP_VAR` | – | optional (default `otp`) | – |

## Delivery callbacks

**Not implemented.** BlackSMS exposes none in its OpenAPI.

For MSG91: set the DLR webhook to a new endpoint `/api/webhooks/sms`. Verify it by shared secret, record the status against the OTP row id, and never record the code.

## Testing

1. Send a code to an approved staff number.
2. Confirm receipt time, and confirm the sender header matches the DLT header.
3. Confirm that a wrong code counts an attempt and that code 6 within the hour is refused.

## Cost considerations

- **Typical DLT transactional OTP:** ₹0.15–0.25 per SMS plus GST.
- **Rate limits** (5 codes per number per hour, 20 per IP per hour, 60 s cool-down) cap the cost of abuse.
- **Email fallback** costs nothing extra on Resend Pro.
