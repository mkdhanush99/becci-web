# Verification centre

A member asks BECCI to verify one registration on a business (Udyam, GSTIN, CIN, LLPIN, FSSAI) with a proof document.
A Passport badge such as **"Udyam verified"** appears only after an officer approves, and only for that exact number.

## Member (`/verification`)
- Per business and registration: Not added / Self-declared / Waiting for review / New document needed / Not approved / Verified / Badge withdrawn.
- Request: upload PDF, JPG or PNG (5 MB, content-checked) and consent to officers viewing it. Up to 10 requests a day.
- Can cancel a waiting request. Email at each step (`verificationUpdate`) and an in-app notification.
- Changing the number removes the badge; re-saving the same number keeps it.

## Officers (`/admin/verify`, Membership operations: Super admin, Membership officer)
- Queue: Waiting (oldest first), New document asked, Verified, Rejected and withdrawn. Figures: waiting, badges, average time to decide.
- Request page: the document (opened through `/api/verification/<id>/doc`, officers only, every opening audited), the number as submitted and as on record now (Same / Changed), earlier requests.
- Optional government register lookup (IDSpay; billed, cached 30 days). A lookup alone never gives a badge.
- Decisions: Approve (officer must confirm comparing document, number and business name; refused if the number changed), Ask for a new document, Reject, and later Withdraw the badge. Reasons are required except for approval. All audited (Audit log → verification).

## Not covered
Identity and professional credentials are not verified; credentials stay "Self-declared". No Aadhaar or community document is used for badges.

## Tests
`node scripts/e2e-verification.cjs <outdir>` against a production build started with `ALLOW_TEST_OTP=true EMAIL_TRANSPORT=capture`.
