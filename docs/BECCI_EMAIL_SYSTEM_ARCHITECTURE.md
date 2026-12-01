# BECCI email and communication system: architecture

**Owner:** Claude Code. **Status as of:** 2026-12-01.

## 1. Principles

- **One sender.** Nothing in the app calls Resend directly. Every message goes through `src/lib/email`.
- **Typed templates and shared layout.** Templates live in `src/lib/email/templates/index.ts` and use the shared `layout.ts`. No email HTML is written inside server actions.
- **Email never breaks a transaction.** Sends run after the HTTP response with Next.js `after()`, and failures are recorded rather than thrown.
- **No always-on worker.** This matches Hostinger shared Node.js hosting. Retries are bounded and inline. The weekly digest is an HTTP endpoint that a Hostinger cron job calls.
- **Minimal data.** The delivery log never stores OTPs, tokens, message bodies, full document links or full email addresses.

## 2. Modules

| File | Responsibility |
|---|---|
| `types.ts` | `Category`, `Rendered`, `Recipient` |
| `brand.ts` | Official palette, organisation footer text, portal and asset base URLs |
| `layout.ts` | Table-based responsive layout. Blocks: `para`, `lead`, `facts`, `note`, `code`, `button`, `image`, `list`, `signature`. Also `esc` (HTML escaping) and `safeUrl` (http/https only) |
| `templates/index.ts` | 35 templates. Each has a category, a title, synthetic sample data, and `render()` returning `{subject, preview, html, text}` |
| `preferences.ts` | Category catalogue (mandatory or optional), `allows()` and quiet hours |
| `client.ts` | Resend SDK client (server only), sender identities, reply-to |
| `send.ts` | `sendNow()` sends and waits; `sendEmail()` sends after the response. The pipeline is in section 3 |
| `index.ts` | Public entry point: `statusEmail()` (membership lifecycle), `emailMember()` (looks up the member by id after the response), `adminAlert()` |
| `admin-alerts.ts`, `alert-recipients.ts` | Role-group routing for admin alerts (`ADMIN_ALERT_EMAILS`) |
| `webhook.ts` | Svix-style HMAC signature verification and the event-to-status map |
| `logging.ts` | Address masking, short hashes and address validation |

**Routes:**

- `POST /api/webhooks/resend`: delivery events.
- `GET /api/cron/digest`: weekly digest; needs a Bearer `CRON_SECRET`.
- `/admin/communications`: log, templates, suppressions and setup.
- `/admin/communications/preview?t=<key>`: template preview with sample data; never sends.

## 3. The send pipeline (`sendNow`)

1. Build the duplicate key: `template:recipientRef:entity`, or a key the caller passes explicitly (OTP uses `otp:<otp-row-id>`, never the code).
2. **Duplicate check.** If an `EmailLog` row already has this key, return `duplicate` and send nothing. The unique index also closes the race between concurrent triggers.
3. **Validate the address.** If it is invalid, log `skipped`.
4. **Preferences and consent.** Mandatory categories always pass. Optional categories follow the member's choices. Announcements also need the communication consent recorded at registration. If blocked, log `skipped`.
5. **Quiet hours** (if the member turned them on). Optional categories between 21:00 and 08:00 IST are logged `skipped`. The in-app notification remains, and the digest includes it.
6. **Suppression.** An address that hard-bounced or complained is logged `suppressed`.
7. Insert a `queued` row, then render.
8. **Transport:**
   - `EMAIL_TRANSPORT=capture` (tests only, never with `APP_ENV=production`) writes a JSON file.
   - With no `RESEND_API_KEY`, the row is logged `skipped`.
   - Otherwise send through Resend with the same idempotency key, so the provider also de-duplicates. Up to 3 attempts, 600 ms and 1200 ms apart, for transient errors (rate limit, application or server error, network). Permanent errors fail at once.
9. The row ends as `sent` with the provider id, or `failed` with the error name. Webhooks later move it to `delivered`, `delayed`, `bounced` or `complained`.

**Status meanings:** `sent` means Resend accepted the message, not that it was delivered. Only a webhook sets `delivered`.

## 4. OTP

| | SMS (default) | Email |
|---|---|---|
| Provider | `src/lib/sms.ts` adapter: BlackSMS, MSG91 or Fast2SMS by `SMS_PROVIDER` | Resend, template `otp`, security sender |
| Generation | `crypto.randomInt`, 6 digits | Same function, `issueOtp(mobile, "email")` |
| Storage | HMAC-SHA256 with `OTP_SECRET` | Same `Otp` table (`channel = email`) |
| Expiry | 10 minutes (Figma A3) | Same |
| Attempts | 5 per code | Same |
| Cool-down | 60 s between codes | Same |
| Rate limit | 5 per number per hour; 20 per IP per hour | Same |
| Previous codes | Only the newest code verifies, so issuing a code invalidates older ones; a used code is deleted | Same |
| Logging | Never logged | The delivery log keys on the OTP row id; the code is never stored |
| Test code `1234` | Only when `APP_ENV` is not production and (`NODE_ENV=development` or `ALLOW_TEST_OTP=true`) | Same rule |

**Channel policy.**

- Members sign in with SMS by default.
- On the code screen, after the cool-down, "Email me the code instead" sends the code to the email saved on the account. The response is generic, so it does not reveal whether an email exists.
- Registration still confirms the mobile by SMS.
- Admins use the SMS code plus a TOTP authenticator (U0).
- Mobile verification is recorded through `tempNo`, the temporary registration number. Email ownership is not marked "verified" anywhere: an email code proves access for that sign-in only.

## 5. Passwords

BECCI accounts have **no passwords**: access is by a code sent to the registered mobile (or email). The brief's "forgot password" journey therefore maps to two existing paths:

- **Lost mobile:** account recovery (A5). The member gets an acknowledgement email (`recovery`), the membership group gets an admin alert, and an officer verifies the request before anything changes. Nothing is reset automatically.
- **Changing the sign-in number:** a code is sent to the new number, then the `mobileChanged` security email goes out.

**Not built:** reset tokens and a "new password" form. They would add a credential the platform does not use.

## 6. Security notes

- **Secrets stay in the server environment:** `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `CRON_SECRET` and `SMS_API_KEY`. None is bundled into client code.
- **Webhook checks:** signature (HMAC-SHA256), a 5-minute timestamp window and a constant-time compare. The body is read only after verification.
- **Content limits:**
  - Admin alerts contain no member contact data.
  - Support emails never include message bodies.
  - The certificate template links to the portal and never attaches a file.
- **Input handling:** every dynamic value is HTML-escaped. Every CTA goes through `safeUrl()`.
