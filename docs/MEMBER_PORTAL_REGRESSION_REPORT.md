# Member Portal — Regression Report

Branch: `claude/member-portal-ux`. Production build on a local test database (`ALLOW_TEST_OTP=true`, email/SMS/push in capture mode). OTP rows were cleared before each suite.

## 1. Static checks

| Check | Result |
|---|---|
| `npx tsc --noEmit` | pass, 0 errors |
| `npx eslint src --quiet` | pass, 0 errors (10 pre-existing warnings, none in changed files) |
| `npm run build` | pass |

## 2. Unit tests

| Suite | Result |
|---|---|
| `npm run test:gst` | pass |
| `npm run test:email` | pass |
| `npm run test:passport` | pass |

## 3. End-to-end suites (40, including the new `e2e-search`)

**Passed in the full run (33):** account, admin, analytics, business, catalogue, chapters, community, dashboard, email, enquiries, events, gallery, hours-locations, invoices, marketplace, meetings-visitors, membership-card, membership, mobile-pwa, monitoring, one-to-one, opportunities, ops, partnerships, passport-ui, passport, pay, presence, privacy, search, signature, typing, verification.

**Failed in the full run, then passed when re-run (7):**

| Suite | Cause | Action | Re-run |
|---|---|---|---|
| hub | New "Biz Connect tools" heading also matched the test's `heading "Biz Connect"` lookup | Heading renamed to "Tools" | pass |
| innovation-hub | Text lookup "Application recorded" also matched the toast "Programme application recorded" (page change was width only) | Test uses an exact match | pass |
| email-failure | Needs a server started with `RESEND_API_KEY=re_invalid_test` and no email capture (as stated in the script) | Re-run with that server | pass |
| visitors | Test runner did not export `SMS_CAPTURE_DIR` to the test process | Re-run with it exported | pass |
| messages | Timing of the "Last seen" label refresh; code unchanged | Re-run (and again after the Messages header fix) | pass |
| registration | Must run on a fresh database (registers 9876500011/12; documented in `NEXT_SESSION.md`) | Re-run on a fresh database | pass |
| onboarding | Depends on registration's members | Re-run on the same fresh database after registration | pass |

**Final state: 40 / 40 suites pass.**

## 4. New tests

`scripts/e2e-search.cjs` checks:
- signed-out `/api/search` → 401; one-letter queries return nothing;
- a directory member is found, and the response contains no mobile, email or `data` fields;
- the signed-in member is never returned; members outside the directory statuses never appear;
- events are found; illustrative sample opportunities never appear;
- a SUBMITTED member gets no invoice results;
- Ctrl+K opens the dialog, results are grouped, Enter navigates;
- navigation groups render, the section filter narrows, and Events, Meetings and My Membership have the correct active state;
- collapsed groups persist across reloads, and `localStorage` holds no token, OTP or session data.

## 5. Features preserved

- APIs, server actions and response shapes are unchanged; one new read-only endpoint (`GET /api/search`) was added.
- Authentication, OTP rules (test OTP only with `ALLOW_TEST_OTP`), sessions and admin TOTP are unchanged.
- Permissions are unchanged: `canInvoice` server checks, directory visibility, passport audience and admin-only routes.
- Database schema and records: no migrations, and no writes from the new code.
- The public website and the admin portal were not modified.
- The membership number, validity, QR and Passport data shown on the dashboard come from existing records only.

## 6. Test changes

- `scripts/e2e-passport-ui.cjs`: the Passport nav link regex accepts "Digital Business Passport".
- `scripts/e2e-innovation-hub.cjs`: exact text match for "Application recorded".
- `scripts/e2e-search.cjs`: new.

## 7. Outstanding

- The full suite shares one database across runs, so registration and onboarding need a fresh database. This is unchanged from before and documented.
- Production: add `CRON_SECRET` in hPanel and set up the cron jobs; verify `NEXT_PUBLIC_SITE_URL`.
