# BECCI membership certificate — QA report

Date: 12 December 2026 (local test environment; nothing deployed). All data below is test data
(quick-login test members, mock Cashfree on :4597, email capture transport).

## Automated lifecycle test — `scripts/e2e-certificate.cjs`

Run in three phases against the production build:

```
node scripts/e2e-certificate.cjs <out> main    # server with EMAIL_TRANSPORT=capture
node scripts/e2e-certificate.cjs <out> fail    # server with an unreachable email provider
node scripts/e2e-certificate.cjs <out> after   # normal server again: resend + cleanup
```

| # | Required test | Result | How it was checked |
|---|---|---|---|
| 1 | Registration without payment must not issue a certificate | PASS | registered member: `/certificate` shows none, PDF route 404, no Generate action, panel reason “not active”, 0 records |
| 2 | Pending payment must not issue a certificate | PASS | checkout started (order CREATED), return page “pending”; 0 records, still APPROVED |
| 3 | Failed payment must not issue a certificate | PASS | signed `PAYMENT_FAILED_WEBHOOK`; server re-checks Cashfree; 0 records, not activated |
| 4 | Successful but unconfirmed payment must not issue a certificate | PASS | Cashfree-verified payment activates the membership but stays unconfirmed; 0 records; panel “awaiting confirmation”; member told “being confirmed” |
| 5 | Admin-confirmed eligible payment must issue a certificate | PASS | Confirm payment (dialog) → `BECCI-CERT-YYYY-NNNNNN`, 32-char token, basis payment, audit entries; email with subject “Your Official BECCI Membership Certificate”, PDF attached (`%PDF-`), verify link and body text |
| 6 | Approved fee waiver must follow the configured issuance policy | PASS | policy off → activation with a recorded waiver issues nothing (reason shown); policy on → Generate issues with basis “waiver”, no payment row created |
| 7 | Repeated webhook events must not create duplicate certificates | PASS | 3 repeats before and 3 after confirmation, return-page reloads: 1 certificate, 1 payment, 1 email. **7c:** 5 simultaneous Generate form submissions → exactly 1 certificate |
| 8 | Email failure must preserve the generated certificate | PASS | provider unreachable: certificate ISSUED, verifies as valid, delivery “failed” shown on the record and in Certificates → Delivery failed |
| 9 | Admin must be able to resend the certificate | PASS | Resend (dialog) → second email, send count 2, audited; **9b:** resend after the failure → delivered, status “sent” |
| 10 | Valid QR must show a green verified status | PASS | QR decoded from the rendered PDF (jsQR at 200 dpi) equals the verification link; page shows VALID CERTIFICATE, green, authenticity sentence |
| 11 | Revoked QR must show a revoked status | PASS | revoke with reason → same QR shows REVOKED (red); PDF carries the “Revoked on …” overlay; member page says revoked; audited |
| 12 | Invalid QR must not display a valid status | PASS | random, one-character-tampered, too-short and path-traversal tokens → NOT FOUND; the word “valid certificate” never shown |
| 13 | Private member information must remain protected | PASS | verification page contains none of: email, mobile, internal id, receipt, payment id, order id, DOB, application/registration no., ₹, “payment”, community, disability; PDFs 404 for anonymous users and other members; database id does not work as a token; moderator cannot open certificate admin |

Also verified: reissue (old verifies “Replaced”, new valid, history shows both); Super-admin-only settings (membership
officer sees read-only); jurisdiction-scoped lists; member page preview keeps the A4 landscape ratio at 1440 px and 390 px
(≥ 600 px wide in a sideways-scroll region, no page-level horizontal scroll).

## PDF checks

| Check | Result |
|---|---|
| `pdftotext`: heading, “This is to certify that”, name, membership ID, certificate no., wording | extracted correctly (no ligature breaks) |
| `pdffonts`: every font embedded | Cinzel, Cormorant Garamond ×3, Onest ×2 — all `emb yes` |
| Rendered with poppler at 110, 150 and 200 dpi | layout intact, seal clear of text, QR decodes |
| Page size | A4 landscape 841.89 × 595.28 pt |

## Regression suites (same build)

| Suite | Result |
|---|---|
| e2e membership | PASS (test now clears its own earlier-day reminder log; it failed once only because the IST date rolled over) |
| e2e membership-pay | PASS |
| e2e jurisdiction | PASS (test members now get a test certificate record, as certificates are no longer created on activation) |
| e2e fee-waiver, apply, onboarding, journey, registration, email | PASS |
| e2e route-crawl (122 routes incl. `/certificate`, `/admin/certificates`) | PASS (`/upgrade/return` excluded: it needs an order id by design) |
| unit: test:email, test:jurisdiction, test:fee-waiver | PASS |
| `tsc --noEmit`, `next build`, `check-public-chrome` | PASS |
| ESLint on changed source files | 0 errors (`.cjs` test scripts use `require`, as all existing e2e scripts do) |

## Screens

`docs/certificate/qa/`: member certificate (desktop, mobile), verification valid (desktop, mobile), revoked, invalid,
admin record (awaiting confirmation, issued, delivery failed), admin certificates (issued, pending), email HTML.

## Not done / needs BECCI

- No authorised signatory is configured: the certificate prints only the line, “AUTHORISED SIGNATORY” and the seal until
  a Super admin enters a genuine approved name and designation in Admin → Certificates → Settings.
- The supplied stamp image was not found in the workspace; the seal was built from the described structure. Replace
  `public/brand/becci-seal.png` and `src/lib/pdf/assets/becci-seal.png` with an approved scan if BECCI prefers.
- Physical print test on paper and opening in Adobe Acrobat / macOS Preview / mobile viewers: to be done by BECCI on the
  sample PDF (automated checks used poppler).
- Not deployed. Existing active members get certificates from Admin → Certificates → Pending issuance after deployment
  (see the issuance workflow document).
