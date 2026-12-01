# BECCI MBG — Testing Strategy

Every phase must pass all 5 verification gates before integration approval:

1. **Static Checks:** `npx tsc --noEmit` and `npx eslint src --quiet` (0 errors).
2. **Unit Tests:** `npm run test:passport` (`tsx --test scripts/test-passport-filter.ts`) extended whenever `passport-filter.ts` or domain state machines (`referrals.ts`, `business.ts`) change.
3. **Browser E2E (`scripts/e2e-*.cjs` via Playwright):**
   - Run against `next dev` at **1440×1024** (desktop) and **390×844** (mobile).
   - Assert `document.documentElement.scrollWidth <= 390` on mobile and zero `pageerror` events.
   - Test empty, validation-error, and success states.
4. **Security & Privacy Checks:**
   - Verify unauthenticated access redirects to `/sign-in`.
   - Verify non-admin members are blocked from `/admin/**`.
   - Verify Aadhaar, DOB, parent's name, residential address, private mobile/email, salary, and PAN never appear in public APIs, directories, or Passport outputs.
   - Verify every admin mutation and referral status transition writes to `AuditLog`.
5. **Build Check:** `npx next build` (note: in network-restricted VMs without `fonts.googleapis.com`, verify in CI/local with internet access).
