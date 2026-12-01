# NEXT_SESSION
_Updated: 2026-12-01 · branch `claude/sleepy-sagan-ns1ovd`_

## Completed
- Figma design-system import: tokens (`src/app/globals.css`), fonts, 57 icons, logo, component library (`src/design/ui.tsx`, `interactive.tsx`, `flow.tsx`).
- Registration → OTP → completion → roles → aspirations, all wired to the DB and tested in Chromium at 1440 and 390 px.

## In progress
- Nothing half-written. The next module has not been started.

## Files and modules involved
- `src/design/*` (design system) · `src/app/register/{page,actions}.ts(x)`, `register/details/RegistrationWizard.tsx`, `register/complete`, `register/already-registered`
- `src/app/verify-otp/*`, `src/app/sign-in/*`, `src/app/account-recovery/*`, `src/app/onboarding/{profession,aspirations}/*`
- `src/lib/bdp.ts` (roles, IDs, test OTP), `src/lib/auth.ts` (`verifyOtpCode`, `otpMeta`), `prisma/schema.prisma` (`RecoveryRequest`)
- `docs/figma/FIGMA_TO_CODE.md` (mapping + report), `docs/figma/frames/*.png` (reference renders)

## Unfinished
- `/onboarding/[role]` (C–F flows) does not exist yet. `saveAspirations` redirects there, so it currently 404s.
- `/dashboard` and the member shell do not exist yet. Links from A4 and the "Save and finish later" link point there.
- The admin queue for `RecoveryRequest`.

## Known errors / blockers
- Figma asset downloads need host `www.figma.com` (the `becci-web-figma` environment allows it).
- Open client decisions: see `DECISIONS.md` (Q2, Q4, Aadhaar retention).

## Precise next task
Build **M04 profession-specific onboarding** at `src/app/onboarding/[role]/page.tsx` using frames C1 (10:2 / 31:1577), C2 (31:591 / 10:621), C3 (31:734 / 10:681), D1 (10:169 / 31:1687), D2 (31:867 / 24:1963), D3 (31:992 / 10:730), E1 (10:293 / 31:1763), E2 (31:1124 / 10:792), E3 (31:1290 / 10:861), F1 (10:460 / 31:1861), F2 (31:1456 / 10:926).
Save to `Member.data.bdp.profiles[role]` with save-and-continue. Then build the member shell and T1 dashboard.

## Tests to run
```bash
npx tsc --noEmit
npx eslint src/design src/app/register src/app/verify-otp src/app/sign-in src/app/account-recovery src/app/onboarding
# with the dev server running on :3000 (set -a; . ./.env; set +a; npx next dev):
node scripts/e2e-registration.cjs /tmp
```
