# BECCI master status

As of 2026-12-01, branch `integration/antigravity` (Claude's work plus all 12 Antigravity branches). This is the single status view. Details are in `ANTIGRAVITY_FEATURE_AUDIT.md`, `BECCI_INTEGRATION_REPORT.md` and `docs/figma/FIGMA_TO_CODE.md`.

## Architecture (unchanged)

- **Apps:** one Next.js 15 app, one Prisma schema (SQLite in dev), one auth (`src/lib/auth.ts`).
- **Portals:** the member portal is `(member)/*`, the admin portal is `/admin/*`, and Biz Connect lives inside the member portal (`/biz-connect` hub).
- **Public website:** the pages `/`, `/about`, … are untouched.
- **Domains:** `member.becci.in` and `admin.becci.in` are not configured, and nothing has been deployed.

## Module status

| Area | Status | Routes |
|---|---|---|
| Registration, OTP, sign-in, recovery request | ✅ verified | `/register/**`, `/verify-otp`, `/sign-in`, `/account-recovery` |
| Onboarding (roles, aspirations, role profiles) | ✅ verified (needs a fresh DB to re-run) | `/onboarding/**` |
| Dashboard, completion, notifications, settings, verification placeholder | ✅ verified | `/dashboard`, `/profile/completion`, `/notifications`, `/settings/**`, `/verification` |
| Privacy centre (P1–P3) + Passport section configurator | ✅ / 🟡 | `/settings/privacy`, `/settings/privacy/visibility`, `/settings/privacy/sections` |
| Business builder G0–G6 + hours, locations, gallery, documents | ✅ verified | `/businesses/**` |
| Communication system (Resend email: 35 templates, OTP by email, lifecycle, admin alerts, preferences, digest, webhook, delivery log) | ✅ verified (unit 47/47, `e2e-email.cjs`, `e2e-email-failure.cjs`) · webhook and DNS fixes pending | `src/lib/email/**`, `/settings/communication`, `/admin/communications`, `/api/webhooks/resend`, `/api/cron/digest` |
| Admin console U0–U7 (MFA sign-in, dashboard, members, record with audited reveal, master data, moderation, audit log, admin users/roles) | ✅ verified (`scripts/e2e-admin.cjs`, production build) | `/admin/sign-in`, `/admin`, `/admin/members/**`, `/admin/moderation`, `/admin/master-data`, `/admin/audit`, `/admin/users`, `/admin/enquiries` |
| Catalogue H1–H4 | ✅ verified | `/businesses/[id]/catalogue/**` |
| Digital presence, networking preferences, credentials | ✅ verified | `/presence`, `/networking/**`, `/profile/credentials` |
| Community (discovery, connections, groups, collaboration) | ✅ verified | `/community`, `/connections` |
| Growth tracker (referrals, closures, leaderboard) | ✅ / 🟡 (leaderboard numbers not cross-checked) | `/referrals`, `/growth-tracker`, `/admin/referrals`, `/admin/reports` |
| Meetings, visitors, support, hub | ✅ verified | `/meetings/**`, `/visitors`, `/support`, `/biz-connect`, `/admin/{meetings,visitors}` |
| Requirements and partnerships exchange | 🟠 upstream WIP; tests pass | `/requirements`, `/partnerships`, `/admin/partnerships` |
| Opportunity engine | ✅ verified | `/opportunities/**`, `/admin/opportunities/**` |
| Innovation hub | ✅ showcases; ⚠ programmes, mentors and investors are **[Sample]** data | `/innovation-hub/**` |
| Marketplace and B2B (enquiry, RFQ, quotes, moderation) | ✅ verified | `/marketplace/**`, `/admin/marketplace` |
| Mobile / PWA | ✅ verified (push preferences only; no push sender) | manifest, `/offline` |
| Admin requests queue (recovery, data requests) | ✅ verified | `/admin/requests` |
| Passport back-end, QR, vCard | ✅ verified | `/api/passport/*` |
| **Passport UI: public page, hub, configure, share, QR, PDF (S0–S6)** | ✅ verified (`scripts/e2e-passport-ui.cjs`) | `/p/[slug]`, `/passport`, `/passport/configure`, `/passport/pdf` |
| Enquiries Q1–Q3 (Figma) | ❌ not implemented | nav "Soon" |
| My profile (unified page) | 🟡 `/profile` exists (ops branch); nav still "Soon" | `/profile` |
| Admin U0–U7 Figma restyle, roles/permissions, MFA | ❌ | legacy `/admin` works |
| Membership management (see below) | 🟠 legacy only | `/admin/verify`, `/admin/m/[id]`, `/app/*` |
| OTP SMS (BlackSMS) | ✅ live on preview (real OTP delivered; test code 1234 off) | `src/lib/sms.ts`, env `SMS_PROVIDER/SMS_API_KEY/SMS_SENDER_ID` |
| Email (Resend, `becci.in` verified) | ✅ live on preview (test email delivered) | `src/lib/email.ts`, env `RESEND_API_KEY/EMAIL_FROM` |
| Payments, IDSpay | ⛔ not live | adapters only |

## Incomplete workflows and known risks

1. **Duplicate UIs on shared data:**
   - Referrals: `/referrals`, the `/community` collaborate tab and the legacy `/app/networking`.
   - Connections: `/community` tab and `/connections`.
   - Support: `/support` and the legacy `/app/support`.
   - The legacy directory and marketplace (`/app/*`).
   - Choose one entry point for each and redirect the others. Nothing is duplicated in the data.
2. **`Post` and `Listing` as catch-all stores:** opportunities, partnership requests, reports and community posts are stored as `Post` rows with a `kind` and a JSON body. This works, but it has no DB-level validation or indexes per kind. Consider dedicated tables before production scale.
3. **Sample data:** Innovation Hub programmes, mentors and investors are hard-coded samples. They need real admin-managed records before launch.
4. **Database:** SQLite with `db push` and no migrations. Decide on Postgres and migrations before production.
5. **No public file serving or virus scanning:** logos, catalogue photos, gallery and documents are owner-only.
6. **Passport indexing:** public Passport pages are `noindex` until BECCI decides on search-engine indexing.
7. **Navigation is long:** the sidebar now has many items. The Figma shell was designed for 11, so it needs an information-architecture decision (grouping under Biz Connect).
8. **Integrations:** SMS DLT, Resend, payment gateway and IDSpay are all unconfirmed.

## Membership management: readiness (assessment only; not started)

- **Already exists (legacy and new):**
  - `Member.status` lifecycle (OTP_PENDING → SUBMITTED → … → ACTIVE / HOLD / EXPIRED);
  - `Category` (membership categories, fees, feature matrix, `can()`);
  - `memberNo` / `tempNo` (`BDP-…` ID);
  - `Document` review with history;
  - legacy admin review (`/admin/verify`, `/admin/m/[id]`);
  - `FEATURE_PAYMENTS` flag;
  - `AuditLog`;
  - the T1 dashboard status display.
- **Missing:**
  - a Figma-styled admin review queue and member record (Figma U2/U3);
  - granular admin roles (U7);
  - validity and renewal dates on `Member` (schema change);
  - the payment gateway and `Payment` table (⛔ gateway choice and keys);
  - a membership certificate (PDF, which depends on the PDF renderer decision);
  - membership reports;
  - suspension notices.
- **Dependencies, in order:**
  1. admin roles/permissions model;
  2. schema additions (`validFrom`, `validTo`, `Payment`);
  3. PDF renderer: decided. Certificates reuse the server-side pdf-lib renderer built for the Passport PDF;
  4. payment gateway (blocked).
- **Ready to start now:** steps 1–2, plus the admin approval/rejection/suspension UI on the existing data.

## Preview deployment

- **Addresses:** `https://member.becci.in` and `https://admin.becci.in`, served by one Hostinger Node.js site on the client account `u292126229` (`admin.` is a parked alias). Branch `integration/antigravity`.
- **Data:** SQLite at `/home/u292126229/becci-data/`.
- **Admin mobile:** 8143735105.
- **Admin sign-in:** mobile OTP, then an authenticator app (enrolled on first sign-in). If `DATA_ENCRYPTION_KEY` is set or changed later, stored authenticator secrets no longer decrypt; each admin is asked to enrol again (audited).
- **⚠️ DNS:** the `becci.in` root ALIAS now points to `send.forge.rmta.net` (it was `becci.in.cdn.hstgr.net`), and the Resend `rsend` CNAME is missing. Restored with the user's approval on 1 Dec 2026 (root ALIAS back to becci.in.cdn.hstgr.net; rsend CNAME re-added).
- **Pending:** set `OTP_SECRET` and `DATA_ENCRYPTION_KEY` in hPanel; rotate the BlackSMS and Resend keys (they were shared in chat).

## Next priorities

1. BECCI to confirm the U7 permission matrix (Q15) and the master-data versioning (Q6).
2. Consolidate the duplicate entry points (risk 1) and regroup the navigation (risk 7).
3. Membership management (validity, renewal, payments, certificates).
4. Build Enquiries Q1–Q3.
5. Membership management: validity and renewal, then the approval UI (admin roles are done).
