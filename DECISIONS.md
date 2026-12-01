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
- 2026-12-01 · Business registration numbers (Udyam, GSTIN, PAN, FSSAI, …) are stored AES-256-GCM encrypted with `DATA_ENCRYPTION_KEY` (32 bytes; required when `APP_ENV=production`, dev falls back to a derived local key). Only masked values are sent to the browser or the Passport. Format checks only — never "verified". · Figma G5 alert + master prompt.
- 2026-12-01 · PAN on a business is fixed "Never shown" (Figma Visibility note). Other registrations default to Private; member may choose Public or BECCI members.
- 2026-12-01 · Business completion weights (no Figma spec): name 10, logo 10, a contact field 10, category 20, constitution 15, description 25, any registration 10. The T2 "Business identity" section counts as done when name, category, constitution and both descriptions exist. · Proposal, for BECCI to confirm.
- 2026-12-01 · Business email/phone/contact person are never placed on the Passport (no field in the contract); "Contact on request" will be served by Enquiries. Logo/cover are stored privately and not shown publicly until file checking exists (Figma Upload tile note). · Privacy.
- 2026-12-01 · Business category list (`src/lib/business.ts` TAXONOMY, 13 groups) is provisional; members can suggest a category (stored on the business, audited) for BECCI to review. · Figma G3.
- 2026-12-01 · Catalogue items have item visibility (public / BECCI members / private) and a separate price visibility. The business's own visibility caps every item. A hidden price is never sent: the Passport gets "Price shown to BECCI members" or "Price on request" instead. The Passport lists up to 6 products, featured first. · Figma H1/H2.
- 2026-12-01 · Catalogue photos are private uploads (owner preview via `/api/media/{id}`); `imageUrl` stays null on the Passport until file checking exists. Groups apply to products only; services use a category (Figma H3/H4).
- **OPEN Q4** · Parent's name policy (Figma note "Policy pending BECCI decision Q4"). Currently required: father or mother.
- **OPEN Q2** · Use of gold beyond the Passport signature line (Figma note). Currently the signature line only.
- **OPEN** · Exact retention period and deletion process for Aadhaar documents. Legal review needed.
- **OPEN** · Account-recovery response time ("2 working days (to be confirmed by BECCI)").
- 2026-12-01 · Home-based business locations (`kind: "home"` or matching the member's registered residential address) strip street, area, city and PIN on the server, emitting only `"Home-based business · district, state"` on the Passport. · Privacy rule + K1/K2.
