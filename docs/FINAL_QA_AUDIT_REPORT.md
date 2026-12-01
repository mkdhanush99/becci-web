# BECCI — Final QA Audit Report

**Audit Branch:** `antigravity/qa-audit` (based on `integration/becci-unified` `5400795`)  
**Audit Date:** 2026-12-01  
**Final Recommendation:** **NOT READY FOR CLIENT HANDOVER** *(Upgradeable to `READY FOR CONTROLLED PRODUCTION LAUNCH` only after consolidating remaining feature branches, upgrading vulnerable dependencies, verifying `next build`, and migrating/validating against target PostgreSQL production infrastructure.)*

---

## 1. Executive Summary & Issue Totals

| Metric | Count |
|---|---:|
| **Total Issues Identified** | **15** |
| Critical | 1 |
| High | 7 |
| Medium | 4 |
| Low | 3 |
| **Issues Fixed (on `antigravity/qa-audit`)** | **3** (plus 1 partial mitigation) |
| **Issues Remaining Open** | **12** |

---

## 2. Verification Matrix (Honest Classification)

### Verified & Passed on `antigravity/qa-audit`
- **Prisma Schema Validation (`npx prisma validate`):** Passed.
- **TypeScript (`npx tsc --noEmit`):** Passed (0 errors after clearing stale `.next/types`).
- **ESLint (`npx eslint src --quiet`):** Passed (0 errors).
- **Unit Tests (`npm run test:passport`):** Passed (21/21 subtests in `scripts/test-passport-filter.ts`).
- **Security & AuthZ Suite (`scripts/qa-security-test.cjs`):** Passed (`security headers OK`, `unauth gating OK`, `admin RBAC isolation OK`, `path traversal & upload validation OK`, `media IDOR protection OK`, `HOLD session block OK`).
- **Core Biz Connect Regression Suite (`integration/becci-unified`):**
  - `scripts/e2e-signature.cjs`: Passed (desktop & mobile, 0 page errors).
  - `scripts/e2e-ops.cjs`: Passed (desktop & mobile, 0 page errors).
  - `scripts/e2e-meetings-visitors.cjs`: Passed (desktop & mobile, 0 page errors).
  - `scripts/e2e-hub.cjs`: Passed (desktop & mobile, 0 page errors).
  - `scripts/e2e-mobile-pwa.cjs`: Passed (`manifest, sw.js & /offline OK`, `mobile nav, quick actions, notifications & push prefs OK`, `admin mobile drawer OK`, `desktop OK no page errors`).
- **Independent Feature Branches (Verified in isolation before QA branch):**
  - `antigravity/biz-connect-partnerships` (`6ed290c`): `e2e-partnerships.cjs` passed.
  - `antigravity/membership-management` (`f5c90cd`): `e2e-membership.cjs` passed.
  - `antigravity/events-management` (`8b38ba4`): `e2e-events.cjs` passed.

### Failed or Exhibited Defects
- **`scripts/e2e-hours-locations.cjs` (`antigravity/qa-audit`):** Failed at line 122 (`FAIL other member opened hours`). Streaming `(member)/loading.tsx` flushes HTTP `200` headers before `loadBiz()` calls `notFound()`, returning status `200` instead of HTTP `404` even though unauthorized business data is withheld.
- **`npm audit`:** 7 vulnerabilities (1 critical, 5 high, 1 moderate).
- **Compatibility & Accessibility Sweep (`scripts/qa-compat-a11y.cjs`):** 103/104 checks returned HTTP 200 with **0 horizontal overflows** across `1440px`, `1280px`, `768px`, `390px`, `360px` and **0 missing `<img>` alt attributes**. Identified **14 unlabeled form controls** (across `/`, `/schemes`, `/admin/referrals`, `/admin/meetings`, `/admin/requests`), **missing `<h1>`** on `/admin`, and 1 transient `net::ERR_ABORTED` at `tablet-768` `/`.

### Blocked by Sandbox Environment
- **`npx next build`:** Fails on `next/font/google` fetching `Source_Serif_4` (`fonts.googleapis.com` blocked by sandbox egress policy). Cannot certify production bundle without network access to Google Fonts or self-hosted font files.

### Not Executed
- **Cross-browser Firefox & WebKit testing:** Only Chromium (`playwright`) was executed.
- **PostgreSQL / Supabase live migration & load test:** Only SQLite (`dev.db`) was tested.
- **Live SMS (`BlackSMS` / `MSG91` / `Fast2SMS`), `IDSpay`, `Resend`, & Online Payment Gateway:** Not executed (credentials intentionally inactive).

---

## 3. Master Findings Register

### [C1] Critical — Multi-Branch Fragmentation, Unmerged Modules & Missing Public Passport UI
- **Affected:** Repository branches (`antigravity/*`), `src/design/shell.tsx`, `src/app/p/[slug]` (absent)
- **Description:** `antigravity/biz-connect-partnerships`, `antigravity/membership-management`, `antigravity/events-management`, `networking-community`, `opportunity-engine`, `innovation-hub`, and `marketplace` are not merged into `integration/becci-unified`. In `shell.tsx`, `Digital presence`, `Networking`, `Passport`, and `Enquiries` remain disabled `"Soon"` links, and public `/p/[slug]` awaits Claude's Passport presentation package.
- **Reproduction:** Inspect `git branch -a` and `src/design/shell.tsx`.
- **Recommended Correction:** Execute controlled sequential merge into `integration/becci-unified` with Claude's Passport presentation module before client delivery.
- **Fixed:** No | **Retest:** Pending Claude integration

### [H1] High — Suspended (`HOLD`) Member Sessions Not Revoked or Blocked
- **Affected:** `src/app/admin/actions.ts` (L29), `src/lib/auth.ts` (L81–L90)
- **Description:** `setStatus("HOLD", fd)` passed `{}` instead of `{ revokedAt: new Date() }`, and `getMember()` only checked `s.member.status === "CANCELLED"`. Suspended members retained active portal and API access.
- **Reproduction:** Suspend an active member via `/admin/m/[id]` (`HOLD`), then request `/api/passport/me` with existing `becci_session` cookie.
- **Evidence:** Direct code inspection + verified via `qa-security-test.cjs` after fix.
- **Recommended Correction:** Revoke sessions on `HOLD` and reject `HOLD`/`REJECTED` in `getMember()`.
- **Fixed:** **Yes** (on `antigravity/qa-audit`) | **Retest:** **Passed** (`HOLD session block OK`)

### [H2] High — Missing Server-Side Session Expiration & Post-Change Session Revocation
- **Affected:** `src/lib/auth.ts` (L85), `src/app/(member)/settings/actions.ts` (L35)
- **Description:** `SESSION_DAYS` (`365`) was enforced only via cookie `maxAge`, never checked against `Session.createdAt` on the server; `confirmMobileChange` did not revoke other active sessions.
- **Reproduction:** Replay an old `becci_session` cookie past expiration directly with `curl`.
- **Recommended Correction:** Enforce `Date.now() - s.createdAt.getTime() > SESSION_DAYS * 86400_000` in `getMember()` and revoke other sessions on mobile change.
- **Fixed:** **Yes** (on `antigravity/qa-audit`) | **Retest:** **Passed** (verified via `tsc` & `qa-security-test.cjs`)

### [H3] High — `/api/upload` Spoofable IP Rate Limit & Unbounded Authenticated Uploads
- **Affected:** `src/app/api/upload/route.ts` (L10–L14)
- **Description:** Anonymous upload rate limits trusted client-supplied `x-forwarded-for`, and authenticated members had zero upload rate limiting, risking disk exhaustion in `UPLOAD_DIR`.
- **Recommended Correction:** Enforce per-member upload quotas (`30/hr` added on `antigravity/qa-audit`) and configure trusted proxy IP extraction or challenge anonymous Phase 1 uploads.
- **Fixed:** **Partial** (authenticated rate limit added; proxy `x-forwarded-for` trust still requires infrastructure config) | **Retest:** Verified in `qa-security-test.cjs`

### [H4] High — Known Vulnerable npm Dependencies
- **Affected:** `package-lock.json`
- **Description:** `npm audit` reported 7 vulnerabilities: 1 critical (`cross-spawn` `7.0.0 - 7.0.6`), 5 high (`prisma`, `@prisma/config`, `effect`, `deepmerge-ts`, `postcss`), and 1 moderate (`next` `15.5.29`).
- **Evidence:** `npm audit --json` output recorded on `2026-12-01`.
- **Recommended Correction:** Upgrade `next`, `prisma`, `@prisma/client`, and transitive dependencies in a dedicated maintenance PR.
- **Fixed:** No | **Retest:** Not executed

### [H5] High — Schema Foreign-Key Omissions & Inconsistent `ACTIVE` Member Rows
- **Affected:** `prisma/schema.prisma`, `prisma/dev.db`
- **Description:** Most cross-table member references (`Referral`, `Business`, `Document`, `Passport`, `Ticket`, `Notification`, `Invitation`, `Listing`) lack Prisma `@relation` foreign keys. Live DB inspection found `4` `ACTIVE` members with `categoryId: null` and `1` `ACTIVE` member with `memberNo: null`.
- **Evidence:** Prisma raw query output on `dev.db` (`totalMembers: 4, noCatActive: 4, noMemberNoActive: 1`).
- **Recommended Correction:** Enforce `categoryId` + `memberNo` invariants on activation and add `@relation` FK constraints for PostgreSQL migration.
- **Fixed:** No | **Retest:** Open

### [H6] High — `(member)/loading.tsx` Breaks HTTP `404` Status on Unauthorized `notFound()`
- **Affected:** `src/app/(member)/loading.tsx`, `src/app/(member)/businesses/[id]/load.ts`
- **Description:** Streaming boundary in `loading.tsx` flushes HTTP `200` before `notFound()` executes, causing `e2e-hours-locations.cjs` (`other member opened hours`) to receive HTTP `200` instead of `404`.
- **Evidence:** `task-1231.log` line 303: `FAIL other member opened hours`.
- **Recommended Correction:** Return explicit status handling or remove/scope streaming `loading.tsx` where `notFound()` HTTP status semantics are required.
- **Fixed:** No | **Retest:** Failed in `e2e-hours-locations.cjs`

### [H7] High — Production Build Blocked & PostgreSQL/Health Infrastructure Incomplete
- **Affected:** `prisma/schema.prisma`, `src/app/layout.tsx`, `scripts/prepare-db.mjs`
- **Description:** `next build` requires internet access to `fonts.googleapis.com`; `schema.prisma` uses `sqlite` with `db push` rather than versioned PostgreSQL migrations; no `/api/health` endpoint exists.
- **Recommended Correction:** Self-host fonts (`next/font/local` or verified network build), add `/api/health`, and switch to PostgreSQL migrations before client handover.
- **Fixed:** No | **Retest:** Blocked in sandbox

### [M1] Medium — CSV Formula Injection in Admin Export
- **Affected:** `src/app/admin/export/route.ts` (L5)
- **Description:** `csv()` escaped quotes but did not neutralize cells starting with `=`, `+`, `-`, `@`, `\t`, `\r`.
- **Fixed:** **Yes** (prefixed dangerous leading characters with `'`) | **Retest:** Verified by TypeScript/ESLint; runtime download gated by `requireAdmin()` in `qa-security-test.cjs`

### [M2] Medium — Concurrent Read-Modify-Write Risk on JSON Columns (`Member.data`, `Post.body`)
- **Affected:** `referrals/actions.ts`, `visitors/actions.ts`, `connections/actions.ts`, `meetings/actions.ts`
- **Description:** Storing nested notes/attendances inside JSON string columns without optimistic locking risks overwriting concurrent updates.
- **Fixed:** No | **Retest:** Open

### [M3] Medium — High Latency at 25–50 Concurrent Users Under `next dev` + SQLite
- **Affected:** `/schemes` (`p95 = 15,455 ms` @50), `/dashboard` (`p95 = 9,753 ms` @50), `/referrals` (`p95 = 8,701 ms` @50)
- **Evidence:** `scripts/qa-load-test.cjs` empirical telemetry.
- **Fixed:** No | **Retest:** Open (re-test on `next start` + PostgreSQL)

### [M4] Medium — Untested Secondary Browsers & Transient Tablet Load Abort
- **Affected:** Firefox, WebKit; `tablet-768` `/`
- **Description:** Only Chromium executed; `tablet-768` `/` hit one `net::ERR_ABORTED` during rapid context teardown.
- **Fixed:** No | **Retest:** Open

### [L1] Low — 14 Unlabeled Form Inputs Across Public & Admin Pages
- **Affected:** `/`, `/schemes`, `/admin/referrals`, `/admin/meetings`, `/admin/requests`
- **Evidence:** `qa-compat-a11y.cjs` DOM scan.
- **Fixed:** No | **Retest:** Open

### [L2] Low — Missing Semantic `<h1>` Heading on `/admin`
- **Affected:** `src/app/admin/page.tsx` (and streaming timing on `/notifications`, `/settings/privacy`)
- **Evidence:** `qa-compat-a11y.cjs` (`h1: 0` at both `1440px` and `390px` on `/admin`).
- **Fixed:** No | **Retest:** Open

### [L3] Low — No Automated Orphan Cleanup for Abandoned Unlinked Uploads
- **Affected:** `uploads/`, `Document` (`memberId: null`)
- **Description:** Failed/abandoned Phase 1 registrations leave orphaned files in `UPLOAD_DIR`.
- **Fixed:** No | **Retest:** Open
