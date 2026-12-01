# NEXT_SESSION
_Updated: 2026-12-01 · branch `claude/sleepy-sagan-ns1ovd`_

## Completed
- Figma design system (`src/design/*`, tokens in `src/app/globals.css`).
- M01–M04: registration → OTP → completion → roles → aspirations → role profiles.
- Member shell (`src/design/shell.tsx`, route group `src/app/(member)/`) and the T1 dashboard (`/dashboard`), with real data only.
- Each of these has a browser test at 1440 and 390 px (scripts listed below).

## In progress
- Nothing half-written.

## Files and modules involved
- Shell and dashboard: `src/design/shell.tsx` (`NAV` with `ready` flags), `src/app/(member)/{layout.tsx,actions.ts,dashboard/page.tsx}`, `src/lib/member-view.ts` (membership label, role progress, completion, activity)
- Earlier modules: `src/app/register/*`, `verify-otp`, `sign-in`, `account-recovery`, `onboarding/*`, `src/lib/{auth,bdp,profiles}.ts`

## Unfinished
- Disabled ("Soon") nav: My profile, Businesses, Digital presence, Networking, Passport, Privacy, Enquiries, Notifications, Verification, Settings. Enable each by setting `ready: true` in `NAV` when its page exists under `src/app/(member)/`.
- `/businesses/new` (G1) does not exist. Business-role members are sent there at the end of onboarding.
- Mobile top bar (7:346) is not built yet. Use it for inner pages.
- No admin queue for `RecoveryRequest`.

## Known errors / blockers
- Figma asset downloads need host `www.figma.com` (the `becci-web-figma` environment allows it).
- Open client decisions: `DECISIONS.md`.

## Precise next task
Build **T3 Notifications** (44:766 / 22:893), **T4 Account settings** (44:992 / 22:986, incl. device sessions and sign out of other devices from the `Session` table), **R0 Verification — not available yet** (44:1225 / 22:1083) and **T2 Profile completion** (22:507 / 44:1450), all under `src/app/(member)/`. Add the Mobile top bar (7:346) to `src/design/shell.tsx`. Then set those `NAV` items to `ready: true`.

## Tests to run
```bash
npx tsc --noEmit
npx eslint src/design src/app src/lib --quiet
# dev server: set -a; . ./.env; set +a; npx next dev   (port 3000)
node scripts/e2e-registration.cjs /tmp && node scripts/e2e-onboarding.cjs /tmp && node scripts/e2e-dashboard.cjs /tmp
```
Notes:
- The registration test registers 9876500011/12. On a reused DB, delete those members first.
- The dashboard test also needs 9876500013, a new registrant with no roles. Create it with the snippet in the git history of this file, or register a member and skip B1.
