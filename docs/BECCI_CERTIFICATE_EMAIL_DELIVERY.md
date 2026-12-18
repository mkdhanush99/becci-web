# BECCI membership certificate — email delivery

Sender: the existing Resend integration (`src/lib/email/send.ts`, `sendNow`). Template key `certificate` in
`src/lib/email/templates/index.ts`. Delivery: `deliverCertificate()` in `src/lib/certificate-server.ts`.

## Message

- Subject: **Your Official BECCI Membership Certificate**
- To: the member’s registered email address.
- Body (as specified): “Dear [Name], Welcome to BECCI…”, the certificate facts (certificate number, membership ID,
  category), a **Verify your certificate** button with the verification link, a link to the member portal page, signed
  “Regards, BECCI Membership Team”.
- Attachment: `BECCI-Membership-Certificate-<certificate no>.pdf` (the official PDF, rendered at send time).
- Sent as transactional/urgent: not held by quiet hours or optional-email preferences.

Rendered example (test data): `docs/certificate/qa/certificate-email-test-data.html`.

## When it is sent

- Automatically once, right after issue (when “Email the certificate when it is issued” is on — default on). It runs
  after the response (`after()`), so the admin action or webhook is never slowed or broken by email.
- On **Resend email** by an operations admin (confirmed in a dialog).
- On **Reissue** if the officer leaves “Email the new certificate to the member” ticked.

## Recording

`MembershipCertificate` keeps `deliveryStatus` (pending · sent · failed · skipped), `deliveryDetail`, `deliveredAt` and
`sendCount`. Each send is also an `EmailLog` row (masked recipient, template, status, provider id) and an audit entry
(`certificate:email` / `certificate:resend`).

| Outcome | deliveryStatus | Admin sees |
|---|---|---|
| Provider accepted | sent | “Emailed”, time, count |
| Provider/network error after 3 attempts | failed | “Delivery failed — resend from Admin”; listed under Certificates → Delivery failed |
| No valid address, suppressed address, email not configured | skipped | “Not emailed” with the reason |

**A failed email never removes or invalidates the certificate.** It stays issued and verifies as valid; the member can
download it from `/certificate`, and an admin can resend.

## Duplicates

Automatic delivery runs only when `sendCount = 0`. Each attempt has its own idempotency key
(`certificate:<certificate id>:<attempt>`), which is also passed to Resend as its idempotency key, so a retried request
or a repeated job cannot send the same email twice. Repeated webhooks and reloads do not trigger new emails (tested).

## Configuration

Uses the existing `RESEND_API_KEY` and sender settings; no new secrets. Test runs use `EMAIL_TRANSPORT=capture`
(never in production), which writes each message (with attachment name, size and the first bytes) to a JSON file.
