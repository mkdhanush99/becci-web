# BECCI — Final Client Handover Checklist

## Pre-Launch Blockers (Must Complete Before Handover)

- [ ] **1. Consolidate Unmerged Feature Branches (Owner: Claude):**
  - Reconcile and merge `antigravity/qa-audit` (security fixes H1, H2, H3 partial, M1), `antigravity/biz-connect-partnerships` (`6ed290c`), `antigravity/membership-management` (`f5c90cd`), and `antigravity/events-management` (`8b38ba4`) with `integration/becci-unified` (`5400795`).
  - Integrate public Digital Business Passport presentation (`/p/[slug]` & `/passport`).
- [ ] **2. Fix Remaining High/Medium Engineering Items:**
  - Fix HTTP `404` status assertion on `(member)/businesses/[id]/hours` with `(member)/loading.tsx` (**H6**).
  - Remediate `npm audit` CVEs (`cross-spawn`, `prisma`, `postcss`, `next`) (**H4**).
  - Add `/api/health` endpoint and self-host or verify Google Fonts build in CI (**H7**).
  - Enforce PostgreSQL schema relations, `categoryId`/`memberNo` activation invariants (**H5**), and atomic transactions on JSON updates (**M2**).
- [ ] **3. Run Full Production Verification (`next build` + `next start`):**
  - Run `npx next build` cleanly in an environment with font access.
  - Re-run all Playwright E2E scripts + security + load tests (`10`, `25`, `50`, `100` concurrency) against compiled production server + PostgreSQL.
  - Execute cross-browser verification in Firefox and WebKit, plus accessibility remediation for unlabeled inputs (**L1**) and `/admin` `<h1>` (**L2**).
- [ ] **4. Provision Production Environment Variables & Infrastructure:**
  - `APP_ENV="production"`, `ALLOW_TEST_OTP=""`
  - Strong random `OTP_SECRET` and 32-byte `DATA_ENCRYPTION_KEY`
  - Production `DATABASE_URL` (PostgreSQL/Supabase) and persistent `UPLOAD_DIR` outside deploy directory
  - `SMS_PROVIDER`, `SMS_API_KEY`, `SMS_SENDER_ID`, `SMS_DLT_TEMPLATE_ID_OTP`, `IDSPAY_ENV="prod"`, `NEXT_PUBLIC_SITE_URL`
  - Verify off-site backups cover both PostgreSQL and `UPLOAD_DIR`.
