# NEXT_SESSION
_Updated: 2026-12-01 · branch `claude/sleepy-sagan-ns1ovd`_

## Completed
- Figma design-system import: tokens (`src/app/globals.css`), fonts, 57 icons, logo, components (`src/design/ui.tsx`, `interactive.tsx`, `flow.tsx`).
- M01–M03: registration → OTP → completion → roles → aspirations.
- M04: profession onboarding for every role (`/onboarding/[role]`), with save-and-continue and autosave.
- All of the above wired to the DB and tested in Chromium at 1440 and 390 px.

## In progress
- Nothing half-written. The next module has not been started.

## Files and modules involved
- Design system: `src/design/*`, `src/app/globals.css`
- Registration and auth: `src/app/register/*`, `src/app/verify-otp/*`, `src/app/sign-in/*`, `src/app/account-recovery/*`, `src/lib/auth.ts`, `src/lib/bdp.ts`
- Onboarding: `src/app/onboarding/{profession,aspirations,[role]}/*`, `src/lib/profiles.ts`
- Docs: `docs/figma/FIGMA_TO_CODE.md`, reference renders in `docs/figma/frames/`

## Unfinished
- `/dashboard` (T1) and the member shell (Shell/Sidebar 7:96, Mobile tab bar 7:345, Mobile top bar 7:346) do not exist yet. Onboarding ends on `/dashboard`, which currently 404s.
- `/businesses/new` (G1) does not exist. Members with the business role are sent there.
- No admin queue for `RecoveryRequest` yet.

## Known errors / blockers
- Figma asset downloads need host `www.figma.com` (the `becci-web-figma` environment allows it).
- Open client decisions: `DECISIONS.md` (Q2, Q4, Aadhaar retention).

## Precise next task
Build the **member shell + T1 dashboard**:
1. `src/design/shell.tsx`: Sidebar from Figma 7:96 (sections Share, Inbox, Account; business switcher), Mobile tab bar 7:345 (Home, Profile, Passport, Enquiries, More), Mobile top bar 7:346.
2. A route group layout for the member pages that uses the shell and requires a session.
3. `/dashboard`: T1 returning (22:2 / 22:728) and new-registrant states (22:819), with real data — registration, membership and verification shown separately; profile completion from `bdp.profiles`.
4. Then T2 (22:507 / 44:1450), T3 (44:766 / 22:893), T4 (44:992 / 22:986), R0 (44:1225 / 22:1083).

## Tests to run
```bash
npx tsc --noEmit
npx eslint src/design src/app/register src/app/verify-otp src/app/sign-in src/app/account-recovery src/app/onboarding src/lib
# dev server: set -a; . ./.env; set +a; npx next dev   (port 3000)
node scripts/e2e-registration.cjs /tmp && node scripts/e2e-onboarding.cjs /tmp
```
(The registration test registers 9876500011/12, so on a reused DB delete those members first, or change the numbers.)
