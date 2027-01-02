# BECCI membership certificate — public verification

Page: `src/app/verify/certificate/[token]/page.tsx` → `https://member.becci.in/verify/certificate/<token>`.
Data: `verifyView(token)` in `src/lib/certificate-server.ts`.

## How it works

- The QR code and the printed URL on each certificate carry a random 32-character token (192 bits). It is not the
  certificate number, the membership number or a database id, so links cannot be guessed or enumerated.
- The page reads the **live record** every time (`force-dynamic`, `noindex`). A downloaded or printed PDF never changes
  the result: revoke a certificate and its QR shows REVOKED immediately.
- Tokens are format-checked (`^[A-Za-z0-9_-]{20,64}$`) before any lookup.

## Results

| Result | Badge | Tone | Message |
|---|---|---|---|
| active | VALID CERTIFICATE ✓ | green | This certificate is authentic and has been issued by BECCI. |
| expired | MEMBERSHIP EXPIRED | amber | Issued by BECCI, but the membership has expired. Not valid until renewed. |
| inactive | MEMBERSHIP NOT ACTIVE | amber | Issued by BECCI, but the membership is suspended or cancelled. |
| revoked | REVOKED ✕ | red | This certificate has been revoked by BECCI. It must not be relied on. |
| reissued | REPLACED ✕ | red | Replaced by a reissued certificate; ask the member for the current one. |
| invalid | NOT FOUND ✕ | red | No BECCI certificate matches this link; do not rely on the document. |

Shown with the result: member name, certificate number, membership category, date of issue, current membership status,
certificate status, validity (when active), revocation date (when revoked), and “Checked <date, time> IST against the
official BECCI membership register”.

## Privacy

Never shown or sent to the page: mobile number, email, date of birth, address, caste/community, disability information,
documents, payment amounts, receipts, order ids, application/registration numbers, internal database ids. The e2e test
checks the rendered page for each of these.

PDF routes are private:

| Route | Who |
|---|---|
| `/api/membership/certificate` | the member (own current certificate) or an operations admin with the member in scope |
| `/api/certificates/<id>/pdf` | the owner, or a scoped operations admin (includes revoked/replaced copies, overlaid) |
| `/api/certificates/preview?member=` | scoped operations admins only (SPECIMEN) |

Anyone else gets 404. Responses are `Cache-Control: private, no-store` and `X-Robots-Tag: noindex`.

## Host

The verification URL is built from `NEXT_PUBLIC_SITE_URL` (member.becci.in in production). The middleware does not
redirect `/verify/...`, so the link works on the member host. Screenshots: `docs/certificate/qa/verify-*.png`.
