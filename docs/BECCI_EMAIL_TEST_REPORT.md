# Email and communication test report

**Date:** 2026-12-01. **Build:** production (`next build` and `next start`). **Data:** synthetic recipients only (`@example.in`). No message was sent to a real member.

## Automated

| Suite | Result | Covers |
|---|---|---|
| `npm run test:email` (unit, 47 tests) | **47/47 pass** | All 35 templates: subject, preview, HTML, plain text, official logo, headline, registered office, grievance address, preferences link, no `undefined`/`NaN`, http(s)/mailto-only links. HTML escaping of hostile names. `safeUrl` rejects `javascript:`. Long names; missing optional data. OTP content (code, expiry, warning). Preferences (mandatory, optional, digest default off, consent for announcements). Quiet hours. Webhook signature (valid, tampered, wrong secret, stale, empty). Admin alert routing and fallback. Address validation and masking. TOTP (RFC 6238 vector, window, malformed). Admin permission matrix |
| `scripts/e2e-email.cjs` (capture transport) | **pass** | **Email OTP:** request, captured email, code verifies, OTP absent from the delivery log, channel recorded. **OTP rate limit:** 6th code refused. **Support ticket:** member confirmation and support-group admin alert; ticket body and contact data absent. **Digest:** cron auth refused without secret; preference off means nothing sent; opt-in through the UI means 1 sent; repeat run means 0 (duplicate prevention). **Admin suspend/restore:** lifecycle emails; no welcome letter on restore. **Communications console:** log and template preview. **Invalid address:** logged skipped. **Webhook:** bad signature 401; valid bounce marks the log bounced, suppresses the address, sends a delivery-failure alert to the default group; a later send to that address is suppressed |
| `scripts/e2e-email-failure.cjs` (`RESEND_API_KEY=re_invalid_test`) | **pass** | Provider failure is recorded as `failed` after 3 bounded attempts. The support ticket is still created; the user flow is unaffected. Note: the sandbox cannot reach Resend directly, so the error was `application_error` (network), not Resend's own 401 |
| Regression: 22 e2e suites (admin, account, ops, marketplace, meetings-visitors, partnerships, signature, community, business, presence, privacy, passport, dashboard, opportunities, hub, mobile-pwa, gallery, catalogue, hours-locations, innovation-hub) + passport unit 26/26 | **all pass** | Triggers added to these flows do not break them |

## Not tested (and why)

| Item | Status |
|---|---|
| Real inbox rendering (Gmail desktop and mobile, Outlook, Apple Mail dark mode) | **Implemented, not tested.** No mail client is available from here. The layout follows email-safe practice (tables, inline styles, light-only colour scheme, 600 px max, explicit image sizes). Recommend one manual check per client on the preview after deploy |
| Real Resend delivery and webhook from Resend | **Blocked by provider configuration:** the webhook is not set up, and the `rsend` DNS record is missing (see the Resend configuration doc) |
| Forgot password / reset token expiry | **Not applicable:** BECCI has no passwords. Account recovery is officer-reviewed (acknowledgement email tested in unit rendering; trigger wired) |
| Membership renewal, certificate, payment receipt | **Not implemented:** the features don't exist. Templates render (unit) but are not triggered |
| Passport publication and QR email | **Implemented, not sent:** the public Passport page does not exist yet. Templates render (unit) |
| Event QR ticket | **Not implemented:** check-in uses the organiser's live QR. RSVP confirmation is wired (not separately e2e-tested) |
| Referral, marketplace, meeting, partnership, connection emails | **Implemented, not separately asserted** in e2e. Their flows ran in the regression suites without error. Assertions on the captured messages are the next test to add |
| SMS delivery callbacks | **Not implemented.** BlackSMS has none |
