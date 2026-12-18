# BECCI — Existing System Audit (Phase 1)

_Date: 2026-12-10 · Audited against branch `claude/sleepy-sagan-ns1ovd`._

This audit inspects the live BECCI membership platform before any Phase 2–14 change.
Its purpose: record what already exists so later phases **close gaps** instead of
duplicating modules or replacing working features. Nothing here changes code.

## 1. Architecture & stack

| Area | Finding |
|---|---|
| Framework | **Next.js 15.5** (App Router, React 19, Server Actions, Middleware) |
| Language | TypeScript (strict) |
| ORM / DB | **Prisma 6** on **SQLite** (`DATABASE_URL`), file DB at `becci-data/becci.db` on Hostinger. Schema comments note a planned switch to Postgres/Supabase. |
| Styling | Tailwind v4 + in-house design system (`src/design/*`) |
| Email | Resend (`src/lib/email/*`, `EmailLog`, `EmailSuppression`) |
| SMS | Pluggable `SMS_PROVIDER` (`src/lib/sms.ts`); OTP delivery |
| PDF / QR | `pdf-lib`, `@pdf-lib/fontkit`, `qrcode` (membership card, passport PDF) |
| Push | `web-push` (`PushSubscription`) |
| 3D / motion | `three`, `motion` (passport symbol, hero) |
| Hosting | Hostinger Node (member.becci.in), standalone Next build |
| Scale | **60 Prisma models · 170 `page.tsx` · 54 `route.ts` · 46 e2e suites** |

## 2. Data model (60 models — key ones)

- **Member** — identity, `status`, `role` (member/admin), `adminRole`, MFA fields,
  `dob`, `profession`, `communityId`, `categoryId`, membership term, contact-visibility,
  `memberNo`/`tempNo`/`appRef`, `data` (JSON for overflow fields). Holds member PII.
- **Community** — `name`, `state`, `centralObc`, `stateBc`, `reference`, `active`,
  `verifiedAt`. **Seeded for TG & AP only (~260 rows); not the full all-India NCBC list.**
- **Category** — membership categories + `features` (feature-gating).
- **Passport / PassportEnquiry** — public verification page, `slug` (non-guessable),
  audience (public/members), PDF config, QR.
- **Business / CatalogueItem / Listing / ListingReply / Enquiry / EnquiryReply /
  Referral / PartnerLink / ContactRequest** — marketplace + partnerships.
- **VerificationRequest / VerificationHistory** — KYB business verification
  (submitted→approved/reupload/rejected/revoked/withdrawn), private proof `Document`.
- **Payment / Invoice\*** — payments and invoicing (no fee-waiver module yet).
- **Scheme / SchemeApplication\*** — government-scheme matching & applications.
- **AuditLog / AdminNote / ModerationCase / ErrorEvent / JobRun / MonitorCheck /
  Incident** — audit, moderation, ops monitoring.
- **Session / Otp / Invitation / RecoveryRequest / DataRequest / Document** — auth,
  invites, account recovery, DPDP data requests, secure files.

Member PII is protected: `mfaSecret` and verification numbers are AES-GCM encrypted;
contact fields have per-channel visibility (visible/approval/masked, masked by default).

## 3. Authentication & RBAC

- **Members:** mobile OTP (SMS, email fallback), hashed at rest (HMAC), TTL 10 min,
  5 attempts, per-number and per-IP rate limits, never logged. 365-day revocable sessions.
- **Admins:** mobile OTP **+** TOTP authenticator (`mfaSecret`, `mfaAt`); the console is
  reached only after both. Lockout after 5 TOTP fails.
- **Admin roles (`src/lib/admin-roles.ts`):** super_admin, membership_officer, moderator,
  data_steward, support, auditor — with a **capability × role matrix** (`canAct`/`canSee`)
  enforced server-side in `requireAdmin(cap, mode)` on every admin page/action/route.
- **Test/temporary access:** dev `1234` OTP (never in production), env test-number OTP,
  and `/quick` username+password (env-gated, off unless `QUICK_LOGIN` set).
- **Gap:** roles have **no state/district jurisdiction scoping** (Phase 9).

## 4. Registration (current)

- Entry: `/register` → `/register/details` (**single form**, just rebuilt): Personal
  (name, DOB wheel picker, gender), Address (state→district→3 address lines), Caste
  (state-filtered community picker), Profession (single-select role cards), Contact
  (mobile, optional email, consent). → OTP → `/register/complete` → profile onboarding.
- Validation server-side in `src/app/register/actions.ts`.
- **Gaps vs Phase 2:**
  - Gender = `["Male","Female","Transgender","Prefer not to disclose"]` → spec wants
    **Male / Female / Others**, remove transgender wording & the preference field.
  - **No disability-status field** (spec: optional, consented, access-restricted).
  - Address = 3 generic lines → spec wants **Communication / Correspondence / Permanent**
    with structured fields (Door, Street, Village/Town, District, State, PIN, Country)
    and "same as" reuse.
  - Profession is **single-select** → spec wants **multiple roles** (bdp already models a
    `roles[]` array; the register step doesn't yet use it).
  - MSME/Udyam, business classification collected later (onboarding/verify), not in the
    core registration review; Phase 2 Step 5/6 wants them in one reviewable flow.
  - Review-before-submit screen + save/resume: partial (draft saved to device only).

## 5. Member creation & verification workflow (Phase 4)

- Member statuses in use: `OTP_PENDING`, `DRAFT`, `TEMPORARY` (registered, no membership),
  `SUBMITTED`, `UNDER_REVIEW`, `APPROVED`, `REJECTED`, `ACTIVE`, `PENDING`, `VERIFIED`,
  `CANCELLED`. Admin **Applications / Verify** queues, `AdminNote`, `AuditLog`,
  status history, document upload, status-change notifications all exist.
- **KYB** business verification exists (`VerificationRequest`). Community-eligibility
  verification is **not a first-class separate flow** — community is currently self-declared
  with a master-list check; "member-declared vs supporting-doc vs admin-verified vs outcome"
  is only partly modelled. **Gap (Phase 4/Step 4).**

## 6. QR / passport (Phase 5)

- `Passport` with non-guessable `slug`, public verification page `/p/[slug]`, members/public
  audience control, QR (`/api/passport/[slug]/qr`), PDF card, vCard, OpenGraph image.
  No private IDs or documents in the URL. **Largely complete**; remaining: explicit
  regeneration/revocation UI and "never blank QR" guard to re-confirm.

## 7. Business, MSME & marketplace (Phases 6 & 7)

- Marketplace is **built**: business profiles, catalogue, discovery/search, enquiries,
  partnership links, referrals, listing moderation, admin marketplace console, audit.
- Business classification exists (sector/category/registration) in the business module;
  structured multi-classification + "classification history" is **partial**.

## 8. Admin dashboards & analytics (Phase 10)

- Admin console `/admin/(console)/*`: members, applications, verify, moderation, schemes,
  communications, audit, monitoring, users, master-data, analytics (+ schemes analytics),
  exports. **State-wise comparison dashboard** is **partial** (no jurisdiction filter yet).

## 9. Integrations

- Resend (email), SMS provider, web-push, GroMo (financial products), IDSpay (register
  checks / KYB), DigiLocker (onboarding verify return), DLT SMS templates (Airtel).
- All credentials via environment variables; none in source.

## 10. Baseline tests

46 Playwright e2e suites (`scripts/e2e-*.cjs`) + 3 `tsx --test` unit suites
(passport filter, email, GST). `next build` + `tsc` currently green on this branch.

## 11. Duplicate fields / inconsistencies noted

- Gender list duplicated in `register/actions.ts`, `RegistrationWizard.tsx`, `regform.ts`.
- Business name / category captured in both registration-adjacent flows and the business
  module — consolidate labels (Phase 3 "consistent terminology").
- Address captured once (3 lines) but spec expects up to three address types.

## 12. Phase-by-phase status summary

| Phase | Area | Status |
|---|---|---|
| 1 | Audit | **Done** (this doc) |
| 2 | Registration form | **Partial** — gender/disability/address-types/multi-role/MSME-in-flow gaps |
| 3 | Welcome / split-screen | **Partial** — JoinShell split exists; dedicated "Welcome to BECCI" intro missing |
| 4 | Member creation & verification | **Mostly exists**; community-eligibility verification flow is the gap |
| 5 | QR generation | **Mostly done**; regenerate/revoke UI to confirm |
| 6 | Business classification | **Partial** — structured multi-classification + history |
| 7 | Marketplace & partnerships | **Mostly done** |
| 8 | Initial fee waiver | **Not implemented** (Payment model exists; no waiver module) |
| 9 | State-wise admin / RBAC | **Gap** — roles exist, no state/district jurisdiction scoping |
| 10 | State-wise comparison dashboard | **Partial** — analytics exists, no state comparison/filter |
| 11 | UI/UX responsive | **Ongoing** — design system in place |
| 12 | Security / privacy / DPDP | **Mostly in place**; DPDP documentation needed |
| 13 | Testing | **Strong baseline** (46 e2e); new-feature tests to add per phase |
| 14 | Documentation | **This file + per-phase docs to add** |

## 13. Constraints honoured in all later phases

Safe additive migrations only; preserve existing member data, routes, APIs, auth,
membership/verification workflows; no fabricated government data, no fake API verification,
no sensitive-doc exposure, backend-enforced security, no deploy without explicit approval.
