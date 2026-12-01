# BECCI — Antigravity Remaining Work

1. **Public Digital Business Passport Presentation (`/p/[slug]` & `/passport`):**
   - `Passport` model, privacy filter (`src/lib/passport-filter.ts`), QR/share API, and vCard endpoint (`/api/passport/[slug]/vcard`) are implemented.
   - Public rendering page `/p/[slug]` and member Passport editor `/passport` await final integration with Claude's Passport presentation package (`docs/modules/PASSPORT_BRIEF.md`).

2. **Online Payment Gateway (Razorpay / Cashfree):**
   - Membership fee configuration (`/admin/categories`), secretariat offline payment recording (`/admin/membership`), and member payment history (`/my-membership`) are live.
   - Automated online checkout/webhook verification remains to be connected when gateway credentials are provisioned.

3. **Full Integrated Production Build & Consolidated E2E Run:**
   - Merge `biz-connect-partnerships` (`6ed290c`), `membership-management` (`f5c90cd`), and `events-management` (`8b38ba4`) into `integration/becci-unified`, then run `npx next build` (with `fonts.googleapis.com` accessible) and all `scripts/e2e-*.cjs` scripts against the production server (`next start`).
