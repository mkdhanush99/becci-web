# BECCI — Mobile Visual QA

Suite: `scripts/e2e-mobile-ux.cjs` (production build, quick-login test accounts; test data restored afterwards).

## Viewports checked for horizontal overflow
320×568 · 360×800 · 375×812 · 390×844 · 414×896 · 430×932 · 600×960 · 768×1024 · 1024×1366 · 1280×800 · 1366×768 ·
1440×900 · 1920×1080 — pages `/dashboard`, `/activities`, `/discover`, `/notifications`, `/profile`. Result: **no
overflow**; bottom bar fully on screen below 1024px; every tab ≥ 44px.

## Journeys and screenshots (390px unless noted)
state A, B, D, E, E-processing, F, G · birthday card · Activities · Profile & more sheet · Profile · Notifications ·
admin birthday button (1440) · admin funnel (1440) · dashboard and activities at every viewport.

## Assertions
Pay CTA never shown in A/B/D/F/closed; waiver shows "Activate membership"; processing shows "don't pay again";
D shows the officer's reason; G shows the state-coded member number; birthday notification + email once per year;
push payload carries title only; repeated notices collapse; manifest has 192/512/maskable icons; SW keeps the
private-route list.

## Regression run (all PASS)
mobile-ux, dashboard, membership-pay, membership, messages, register-ui (after journey seeds Exchange data),
enquiries, journey, account, community-verify, digilocker, email, mobile-pwa, onboarding, privacy, route-crawl.
Pure checks: `npx tsx scripts/test-home-state.ts` (27), `npx tsx scripts/test-birthday.ts` (8).

## Funnel report
Admin → Analytics → "Member journey, all time" (`src/lib/journey-funnel.ts`): registration started/completed,
verification started/completed, application submitted, approved, payment started, payment confirmed (or waived),
activated, certificate issued. Distinct members, counts only. Live numbers appear after deploy.
