# NEXT_SESSION
_Updated: 2026-12-01 · branch `claude/sleepy-sagan-ns1ovd`_

## Completed
- Design system; M01–M04 (registration, OTP, roles, role profiles).
- Member shell + T1 dashboard.
- T2 profile completion, T3 notifications, T4 settings (mobile change via OTP, email, devices, communication, data export, deactivate/delete request), R0 verification.
- All have browser tests at 1440 and 390 px.
- M11 Passport back-end: `src/lib/passport-types.ts`, `passport-filter.ts`, `passport.ts`, `passport-actions.ts`, `/api/passport/{slug|me|qr}`, `Passport` table. 10 filter unit tests + HTTP e2e pass.
- M06 Business builder G0–G6 (`/businesses/**`, `Business` table, `src/lib/business*.ts`), feeding the Passport. `scripts/e2e-business.cjs` passes.
- `docs/modules/CODEX_PASSPORT_PROMPT.md` (paste-ready prompt for the Passport UI package).
- Team workflow: `docs/modules/MODULE_QUEUE.md`, `docs/modules/PASSPORT_BRIEF.md` (issued to ChatGPT/Astra), `docs/EXTERNAL_DESIGN_PACKAGES.md`.

## In progress
- Nothing half-written.
- The external Passport presentation package is awaited (see the queue). Do not build a competing Passport UI. When it arrives, follow the adoption checklist in `MODULE_QUEUE.md`.

## Files and modules involved
- `src/app/(member)/{dashboard,notifications,verification,profile/completion,settings/**}`, `src/lib/member-view.ts` (completion sections), `src/design/ui.tsx` (`MemberPage`, `GroupList`), `src/design/shell.tsx` (`NAV` ready flags, `SECTION_OF`), `prisma/schema.prisma` (`DataRequest`).

## Unfinished
- Nav items still "Soon": My profile, Digital presence, Networking, Passport, Privacy, Enquiries.
- Business hours, locations, gallery and catalogue (Figma pages 08+) are not built; their completion sections stay uncounted/undone.
- No admin queues yet for `RecoveryRequest` and `DataRequest`.

## Known errors / blockers
- After `prisma db push`, **restart `next dev`**. Otherwise the server keeps the old Prisma client (e.g. `db.dataRequest` is undefined).
- Figma asset downloads need host `www.figma.com` (the `becci-web-figma` environment allows it).
- Open client decisions: `DECISIONS.md`.

## Precise next task
**Catalogue + business hours/locations/gallery** from the next Figma pages (check `docs/figma/frame-inventory.txt` after page 07). Feed Passport `catalogue`, `hours`, `locations`. Then admin queues for `RecoveryRequest` / `DataRequest`.
When the Codex Passport package lands: adopt it (MODULE_QUEUE row 1), add PDF rendering, mark Passport nav ready.

## Tests to run
```bash
npx tsc --noEmit && npx eslint src --quiet
# dev server: set -a; . ./.env; set +a; npx next dev   (port 3000)
node scripts/e2e-registration.cjs /tmp && node scripts/e2e-onboarding.cjs /tmp
set -a; . ./.env; set +a; node scripts/seed-e2e-new-registrant.cjs
node scripts/e2e-dashboard.cjs /tmp && node scripts/e2e-account.cjs /tmp && node scripts/e2e-passport.cjs && node scripts/e2e-business.cjs /tmp
npm run test:passport   # privacy filter unit tests (no server needed)
```
(Repeated sign-ins hit the 5-per-hour OTP limit: the business test clears OTP rows for its two test numbers; for others delete `Otp` rows for 9876500011/13 in the dev DB. The registration test registers 9876500011/12. On a reused DB, delete those members first.)
