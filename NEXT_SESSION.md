# NEXT_SESSION
_Updated: 2026-12-01 · branch `claude/sleepy-sagan-ns1ovd`_

## Completed
- Design system; M01–M04 (registration, OTP, roles, role profiles).
- Member shell + T1 dashboard.
- T2 profile completion, T3 notifications, T4 settings (mobile change via OTP, email, devices, communication, data export, deactivate/delete request), R0 verification.
- All have browser tests at 1440 and 390 px.
- M11 Passport back-end: `src/lib/passport-types.ts`, `passport-filter.ts`, `passport.ts`, `passport-actions.ts`, `/api/passport/{slug|me|qr}`, `Passport` table. 10 filter unit tests + HTTP e2e pass.
- `docs/modules/CODEX_PASSPORT_PROMPT.md` (paste-ready prompt for the Passport UI package).
- Team workflow: `docs/modules/MODULE_QUEUE.md`, `docs/modules/PASSPORT_BRIEF.md` (issued to ChatGPT/Astra), `docs/EXTERNAL_DESIGN_PACKAGES.md`.

## In progress
- Nothing half-written.
- The external Passport presentation package is awaited (see the queue). Do not build a competing Passport UI. When it arrives, follow the adoption checklist in `MODULE_QUEUE.md`.

## Files and modules involved
- `src/app/(member)/{dashboard,notifications,verification,profile/completion,settings/**}`, `src/lib/member-view.ts` (completion sections), `src/design/ui.tsx` (`MemberPage`, `GroupList`), `src/design/shell.tsx` (`NAV` ready flags, `SECTION_OF`), `prisma/schema.prisma` (`DataRequest`).

## Unfinished
- Nav items still "Soon": My profile, Businesses, Digital presence, Networking, Passport, Privacy, Enquiries.
- `/businesses/new` (G1) does not exist. Business-role members are sent there after onboarding.
- No admin queues yet for `RecoveryRequest` and `DataRequest`.

## Known errors / blockers
- After `prisma db push`, **restart `next dev`**. Otherwise the server keeps the old Prisma client (e.g. `db.dataRequest` is undefined).
- Figma asset downloads need host `www.figma.com` (the `becci-web-figma` environment allows it).
- Open client decisions: `DECISIONS.md`.

## Precise next task
**G0–G6 Business builder from Figma** (page 07): `/businesses`, `/businesses/new` (fixes the business-role dead end), identity, hours, locations, gallery. Store in a new `Business` table, feed the Passport `enterprise`/`hours`/`locations` sections through `passport-filter.ts`.
When the Codex/ChatGPT Passport package lands: adopt it (MODULE_QUEUE row 1), then PDF rendering of `/p/[slug]/print` with the pre-installed Chromium and mark the Passport nav item ready.

## Tests to run
```bash
npx tsc --noEmit && npx eslint src --quiet
# dev server: set -a; . ./.env; set +a; npx next dev   (port 3000)
node scripts/e2e-registration.cjs /tmp && node scripts/e2e-onboarding.cjs /tmp
set -a; . ./.env; set +a; node scripts/seed-e2e-new-registrant.cjs
node scripts/e2e-dashboard.cjs /tmp && node scripts/e2e-account.cjs /tmp && node scripts/e2e-passport.cjs
npm run test:passport   # privacy filter unit tests (no server needed)
```
(The registration test registers 9876500011/12. On a reused DB, delete those members first.)
