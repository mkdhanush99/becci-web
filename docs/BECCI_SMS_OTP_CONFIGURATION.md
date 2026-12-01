# SMS OTP configuration: BECCI

## Current state

- **Adapter:** `src/lib/sms.ts`. The provider is picked by `SMS_PROVIDER`; every provider implements `(mobile, code) => Promise<void>`. Adding a provider is one function plus one map entry. Authentication code does not change.
- **Providers in code:**
  - `blacksms` (live on the preview since 1 Dec 2026, sender id `893`; the user confirmed a received OTP);
  - `msg91` (DLT flow API);
  - `fast2sms` (DLT route).
- **Failure behaviour:**
  - If a provider fails, the member sees "Could not send OTP right now". The code and the provider response body are never logged.
  - In production with no provider configured, the app refuses to issue codes rather than dropping them silently.
- **Fallback:** "Email me the code instead" on `/verify-otp` (Resend), when an email is saved on the account.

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
| `SMS_DLT_TEMPLATE_ID_OTP` | – | ✔ (flow/template id) | ✔ |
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
