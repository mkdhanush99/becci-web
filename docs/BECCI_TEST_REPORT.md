# BECCI — Test report (membership gaps, phases A–E)

Run on 2026-12-10/11 (IST) against a production build (`next build` + `next start` on :3000) using the local dev SQLite database.

| Setting | Value |
|---|---|
| Test logins | `QUICK_LOGIN` password accounts |
| Test mobiles | `TEST_MOBILES` with a fixed test OTP, which skips SMS |
| Test OTP mode | `ALLOW_TEST_OTP=true` only for the legacy suites that need it |

None of these test settings exist in production.

Viewports: desktop is 1440×960 and mobile is 390×844.

## Results

| Suite | Covers | Desktop | Mobile |
|---|---|---|---|
| `scripts/e2e-registration.cjs` (Phase A) | Full form: disability with consent, three addresses, multiple roles, MSME/Udyam, review and edit, duplicate guard, encrypted storage, draft hygiene. State/district sync | PASS, no console errors | PASS, no console errors |
| `scripts/e2e-community-verify.cjs` (Phase B) | Declaration vs verification, queue, certificate access (403 for members, other roles and anonymous users), every officer move, notes, history, member status. Official-dataset import guards (`.gov.in`/`.nic.in` only, dry run, checksum) | PASS | PASS |
| `scripts/e2e-jurisdiction.cjs` (Phase C) | State and district admins: lists, exports, records (404 out of scope), legacy review, community queue and documents, certificates, a tampered server action (refused and audited), closed areas, an empty scope, assigning scope | PASS | PASS |
| `scripts/e2e-states.cjs` (Phase D) | Filters, KPIs, charts, comparison table, drill-down, CSV downloads (audited), scoped view | PASS | PASS |
| `scripts/e2e-fee-waiver.cjs` (Phase E) | Approval-gated switch-on, versions, full/percent waivers, category, cap, window, off, case-by-case, one per member, no Payment row, member display, report/CSV, role refusal, audit | PASS | PASS (officer activation at desktop width — see limits) |
| `scripts/e2e-membership.cjs` (regression) | Activation, payments, receipts, renewal, void, certificate/receipt PDFs, daily job | PASS | — |
| `scripts/e2e-admin.cjs` (regression) | Admin console roles and pages | PASS | — |
| `npm run test:jurisdiction` | 6 unit tests | 6/6 | |
| `npm run test:fee-waiver` | 4 unit tests | 4/4 | |
| `next build` | Type check and lint | exit 0 (pre-existing lint warnings only) | |

## Real defects found and fixed during testing

1. The state dashboard's default "to" date used the UTC day, so registrations made after IST midnight were left out. Fixed by using IST dates.
2. Drill-down kept a stale state selection. Fixed by keying the filter form and KPIs by the query string.
3. The community-verification step showed "Done" while information was still required. Fixed.
4. The official-dataset import form lost typed values after an error (React 19 form reset). Fixed by returning the values.
5. The scope form's submit-button value was not received by the server action. Fixed with a hidden `op` field.

## Known test-environment limits

- **Dev server.** It intermittently throws HMR/manifest errors ("Unexpected end of JSON input", "clientReferenceManifest"). These are dev-only and do not reproduce on `next start`, so all suites were run on the production build.
- **Admin member record on phones.** It is a large-screen page by existing design (`LargeScreenOnly`). Mobile passes therefore run officer activation at desktop width.
- **KPI tiles in screenshots.** They count up on load, so a full-page screenshot can catch an intermediate number. This is cosmetic only.
