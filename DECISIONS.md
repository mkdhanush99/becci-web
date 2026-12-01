# DECISIONS
Format: date · decision · reason / source. Items marked **OPEN** need a client decision.

- 2026-12-01 · Figma file `y1VDrC77dlWtHoWtphn4qO` is the visual source of truth; the earlier Stitch styling in `/app` and `/admin` is legacy. · Client instruction.
- 2026-12-01 · Tokens use the Figma variable names 1:1 (`--color-bg-page` → `bg-bg-page`). Text styles are `t-*` utilities. · Traceability to Figma.
- 2026-12-01 · Individual applicants must upload an Aadhaar document and a community certificate during registration (A2 step 3, Upload tile). Business applicants upload a business proof or authorisation letter plus a community certificate. · Client brief overrides the Figma P0 flow, which has no uploads.
- 2026-12-01 · A "Registering as Individual / Business (authorised representative)" selector was added to A2 step 1. · Client brief. Smallest addition.
- 2026-12-01 · Address is 4 fields (street, area, city, PIN), all private. · A2-R shows "Private — 4 lines".
- 2026-12-01 · OTP: 6 digits in production, valid 10 min, 5 tries, 60 s resend gap, 5 per hour. Dev test code `1234` only when `APP_ENV≠production` (staging needs `ALLOW_TEST_OTP=true`). · Figma A3 + client brief.
- 2026-12-01 · Registration ID shown as `BDP-{STATE}-{YEAR}-{000000}` (Figma A4). The existing `tempNo` counter is reused. The internal application ref stays `BECCI-APP-YYYY-000000`.
- 2026-12-01 · After the OTP, registration status = `SUBMITTED` (feeds the existing admin review queue). Membership is approved separately.
- 2026-12-01 · Roles follow Figma B1 (8 roles, incl. Artisan and Retired). Multi-select with one primary. Removing a saved role asks first and keeps the data.
- 2026-12-01 · The registration draft is kept in localStorage on the device ("Saved on this device", per Figma) until the OTP succeeds, then cleared. No tokens or OTPs are stored there.
- 2026-12-01 · Passport QR uses the `qrcode` npm package (MIT, no native deps, server-side SVG/PNG). Writing our own encoder was rejected as error-prone. `tsx` (dev only) runs the filter unit tests. · M11.
- 2026-12-01 · Passport slug = `{first-last}-{6 random chars}` (≈30 bits). Unguessable, so links are not enumerable. "Regenerate link" draws a new suffix; the old link and QR return "not available". Brief example `lakshmi-murthy` had no suffix. · Revocation + privacy.
- 2026-12-01 · Passport "place" = district + state. City and the other address lines are never shown. · Address is private (A2-R).
- 2026-12-01 · `getPassportView` returns a `PassportLookup` (view / members-only / not-available) instead of a bare `PassportView`, so the gate frames (S2-Pr) need no data. Package pages are adapted at adoption. · Brief §4.
- 2026-12-01 · Passport is "not available" publicly unless the member is registered and not rejected/cancelled/expired; `HOLD` shows as suspended. Owners can always preview. · PRD privacy.
- **OPEN Q4** · Parent's name policy (Figma note "Policy pending BECCI decision Q4"). Currently required: father or mother.
- **OPEN Q2** · Use of gold beyond the Passport signature line (Figma note). Currently the signature line only.
- **OPEN** · Exact retention period and deletion process for Aadhaar documents. Legal review needed.
- **OPEN** · Account-recovery response time ("2 working days (to be confirmed by BECCI)").
