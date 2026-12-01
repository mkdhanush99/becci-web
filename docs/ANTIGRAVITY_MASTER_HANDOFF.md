# BECCI — Antigravity master handoff

This is the single authoritative handover for the next implementation phase. Written by Claude Code (engineering lead) on 2026-12-01, against the repository as it stands at the commit below.

- **Repository:** `mkdhanush99/becci-web`
- **Working branch:** `claude/sleepy-sagan-ns1ovd`. All Figma-era work is here.
- **`main`:** `009f512`. It holds the pre-Figma "Stitch" build and is 11 commits behind the working branch. `main` is what the Hostinger staging site deploys. The working branch has **not** been merged or deployed.
- **Git state at handover:** see §L, written last.

Read in this order:
1. This file.
2. `PROJECT_RULES.md`, which holds the permanent rules.
3. `NEXT_SESSION.md`.
4. `DECISIONS.md`.
5. `docs/figma/FIGMA_TO_CODE.md`.

---

## A. Project identity and product vision

- **BECCI** is the Bahujan Entrepreneurs Chamber for Commerce & Industry.
  - Legal form: a Section 8 (non-profit) company, CIN U94110TS2026NPL222589.
  - Address: Begumpet, Hyderabad, Telangana.
  - Tagline: "Building Businesses • Building Bharat".
  - These values are the source of truth in `src/lib/org.ts`.
- **Purpose:** a chamber of commerce for OBC/BC (Bahujan) entrepreneurs, professionals, students and artisans, starting with Telangana and Andhra Pradesh. Members register, are reviewed and approved by BECCI, build a verified-over-time **Digital Passport**, and then reach networking, opportunities, schemes and a marketplace.
- **Positioning and voice:** institutional and trustworthy, "like a bank", warm toward first-time smartphone users, never generic SaaS.
  - Copy is plain, short and second-person.
  - It is honest about status. Registration, membership and verification are always shown separately.
  - It never says "verified" unless something was actually verified.
- **Design language:** set by the approved Figma file (see §F). This is not the older brief in `docs/design/BECCI-App-UI-UX-Brief.md`, which is the pre-Figma Stitch brief; its colour table is legacy.

  | Role | Token (`src/app/globals.css`) | Hex |
  |---|---|---|
  | Midnight institutional blue (inverse bands) | `--color-bg-inverse` | `#081A30` |
  | Primary action, deep royal | `--color-action-primary` | `#10365C` |
  | Sapphire (accent text, focus) | `--color-text-accent` / `--color-border-focus` | `#174A78` |
  | Champagne gold (Passport signature line only) | `--color-signature-gold` | `#C6A15B` |
  | Warm ivory page | `--color-bg-page` | `#F7F5EF` |

  - **Fonts:** Onest (UI) and Source Serif 4 (display and Passport), loaded in `src/app/layout.tsx`.
  - **Radii:** 4, 8 and 12 (`rounded-ds-sm|md|lg`).
- **Domains:**
  - `becci.in`: the public website. It must stay untouched. Note that the public pages also live in this repo: `/`, `/about`, `/membership`, `/leadership`, `/wings`, `/events`, `/news`, `/schemes`, `/knowledge`, `/contact`, `/privacy`, `/terms`.
  - `member.becci.in`: the member portal (planned).
  - `admin.becci.in`: the admin portal (planned).
  - Staging today is `https://mediumseagreen-llama-724783.hostingersite.com` (Hostinger, built from `main`).
- **Portals:**
  - The member portal covers registration, onboarding, dashboard, profile, businesses, catalogue, Passport, privacy, enquiries, networking and settings.
  - The admin portal covers review, verification, member and business management, master data, moderation, audit and roles.
  - Both run from **one Next.js app, one Prisma database and one API**. Domain routing is not set up yet. Future Android and iOS clients will reuse the same server functions through a versioned `/api/v1/*`, which is planned but not built.
- **Product principles:**
  - Server-side privacy filtering.
  - Member-chosen visibility for every field: Public / BECCI members / Contact on request / Private, plus system "Never shown".
  - Verification badges only after real verification.
  - Mobile-first; WCAG AA; reduced motion respected.

## B. Current implementation status

Legend:
- ✅ completed and browser-tested at 1440 and 390 px;
- 🟡 implemented but not fully tested;
- 🟠 partial;
- ⬜ not started;
- ⛔ blocked by an external integration;
- 🔜 later phase.

### B1. Figma-era modules (working branch)

| Module | State | Routes | Main files | API / actions | DB models | Known gaps |
|---|---|---|---|---|---|---|
| Design system import (tokens, fonts, 57 icons, logo, ~25 components) | ✅ | used by every portal page | `src/app/globals.css`, `src/design/{ui,interactive,flow,shell}.tsx`, `src/design/icon-data.ts`, `public/brand/*` | – | – | Some Figma components are only built when a screen needs them |
| M01 Registration A1, A2 ×3 steps, A2-R (plus Aadhaar/community document upload per client brief) | ✅ | `/register`, `/register/details`, `/register/complete`, `/register/already-registered` | `src/app/register/**`, `src/lib/regform.ts` (legacy fields), `src/lib/bdp.ts` | `src/app/register/actions.ts`, `POST /api/upload`, `GET /api/communities` | `Member`, `Document`, `Otp`, `Community`, `Counter` | Q4 parent-name policy open |
| M02 OTP auth A3/A3-D, sign-in A0, recovery request A5 | ✅ | `/verify-otp`, `/sign-in`, `/account-recovery` | `src/lib/auth.ts`, `src/lib/sms.ts` | `verifyCode`, `resendCode`, `signIn`, `requestRecovery` | `Otp`, `Session`, `RecoveryRequest` | No admin queue for `RecoveryRequest` yet. SMS provider not live (⛔) |
| M03 Roles B1 and aspirations B2 | ✅ | `/onboarding/profession`, `/onboarding/aspirations` | `src/app/onboarding/{profession,aspirations}/**` | `saveRoles`, `saveAspirations` | `Member.data.bdp` | – |
| M04 Role profiles C–F, plus Retired/Other | ✅ | `/onboarding/[role]` | `src/app/onboarding/[role]/**`, `src/lib/profiles.ts` | `saveProfileStep` (autosave draft) | `Member.data.bdp.profiles` | – |
| Member shell (sidebar ≥1024, tab bar + More sheet) | ✅ | `(member)` layout | `src/design/shell.tsx`, `src/app/(member)/layout.tsx` | `signOut` | – | The Figma "business switcher" card is not built. Nav items not yet built show "Soon" (`ready:false` in `NAV`) |
| T1 Dashboard (returning / new registrant) | ✅ | `/dashboard` | `src/app/(member)/dashboard/page.tsx`, `src/lib/member-view.ts` | – | – | Real data only; Passport card says "Not published" |
| T2 Profile completion | ✅ | `/profile/completion` | `.../profile/completion/page.tsx`, `completionSections()` | – | – | Weights are the Figma proposal; BECCI to confirm |
| T3 Notifications | ✅ | `/notifications` | `.../notifications/page.tsx` | – | `Notification`, `Session` | – |
| T4 Settings + sub-pages | ✅ | `/settings`, `/settings/{mobile,email,devices,communication,delete}`, `GET /settings/download` | `.../settings/**` | `startMobileChange`, `confirmMobileChange`, `updateEmail`, `revokeSessions`, `updateCommunication`, `requestDataAction` | `DataRequest` | Language and enquiry alerts show "Soon". No admin queue for `DataRequest` |
| R0 Verification placeholder | ✅ | `/verification` | `.../verification/page.tsx` | – | `Document` | P1 verification itself not built (🔜) |
| M06 Business builder G0–G6 | ✅ | `/businesses`, `/businesses/new`, `/businesses/[id]/{identity,category,constitution,registrations,description}` | `src/app/(member)/businesses/**`, `src/lib/business.ts`, `src/lib/business-server.ts` | `src/app/(member)/businesses/actions.ts` | `Business` | Registration numbers AES-GCM encrypted (`DATA_ENCRYPTION_KEY`). Logo/cover are private (not public until file checking exists) |
| M07 Catalogue H1–H4 | ✅ | `/businesses/[id]/catalogue[?tab=services]`, `.../catalogue/service/{new\|id}`, `.../catalogue/manage` | `src/app/(member)/businesses/[id]/catalogue/**`, `src/lib/catalogue.ts` | `.../catalogue/actions.ts`, `GET /api/media/{id}` (owner-only image) | `CatalogueItem` | No drag reorder (menu only). Enquiry buttons wait for Q |
| M11 Passport back-end | ✅ (API) | `GET /api/passport/{slug}`, `GET\|POST /api/passport/me`, `GET /api/passport/qr` | `src/lib/passport{,-types,-filter,-actions}.ts` | `getPassportView`, `getPassportHub`, `getPassportConfig`, `savePassportConfig`, `regeneratePassportLink`, `setPassportStatus`, `setPassportAudience`, `previewPassport` | `Passport` | **No Passport UI yet.** It is being built externally (§D3). PDF not built |
| M11 Passport UI S0–S6 | 🟠 external | planned: `(member)/passport/**`, `/p/[slug]/**`, `/p/[slug]/print` | brief: `docs/modules/PASSPORT_BRIEF.md`, prompt: `docs/modules/CODEX_PASSPORT_PROMPT.md` | – | – | Awaiting Codex/ChatGPT package (`docs/modules/MODULE_QUEUE.md` row 1) |

### B2. Not started in the Figma era (designs exist; see §F)

| Module | State | Figma | Notes |
|---|---|---|---|
| J1 Operating hours, K1/K2 Locations and service area | ⬜ | page 08 | Feeds Passport `hours` / `locations`. **Next task** |
| L1/L2 Gallery and album, I1 Documents and rate cards, M1 Credentials | ✅ (added after handoff: `/businesses/[id]/gallery/**`, `/businesses/[id]/documents`, `/profile/credentials`; `scripts/e2e-gallery.cjs`) | page 08 | Feeds Passport `credentials`; gallery images wait for public file serving |
| N1 Digital presence, O1–O4 Networking preferences | ✅ (added after handoff by Claude Code) | page 09 | `/presence`, `/networking/**`, `src/lib/presence.ts`, `src/lib/member-data.ts`; Passport `presence`/`networking` in `passport-filter.ts`; `scripts/e2e-presence.cjs` |
| P1–P3 Privacy centre | ✅ (added after handoff: `/settings/privacy`, `/settings/privacy/visibility`, `scripts/e2e-privacy.cjs`) | page 10 | |
| Q1–Q3 Enquiries (public form, inbox, detail) | ⬜ | page 10 | Unblocks `enquiryHref` on the Passport and "Send enquiry" on catalogue items. The legacy `Enquiry` model exists (check before reuse) |
| My profile | ⬜ | no dedicated frame; sections live in pages 06/09 | The nav item is "Soon" |
| Admin U0–U7 restyle onto the Figma design | ⬜ | page 13 | The legacy admin works (B3); restyle and wire the new models |
| Admin queues for `RecoveryRequest`, `DataRequest`, category suggestions | ⬜ | U5 pattern | Records are already being created by the member flows |
| PDF Passport rendering | ⬜ | S6 | Use the pre-installed Chromium/Playwright on the server, or a headless service (decision needed, §K) |
| `/api/v1` for mobile apps | 🔜 | – | Reuse `src/lib/*` and server actions |

### B3. Legacy (pre-Figma "Stitch") code: works, but do not extend

Built before the Figma import, styled differently, sharing the same DB and auth (README "Member platform (built)"). I did not re-test these in this phase (🟡).

| Area | Routes | Files / models |
|---|---|---|
| Legacy application wizard | `/join`, `/join/{start,form,aadhaar,welcome}`, `/login`, `/verify` | `src/app/join/**`, `src/lib/regform.ts`, `src/lib/verify.ts` (IDSpay CIN/GST/Udyam/DigiLocker) |
| Legacy member portal | `/app`, `/app/{profile,directory,networking,marketplace,marketplace/[id],requests,schemes,support,support/[id],notifications,devices,invite,kyc,kyc/done,acknowledgement,submitted,register,[feature]}` | `src/app/app/**`, `src/lib/{market,match,people,referrals,tickets,achievements}.ts`. Models: `ContactRequest`, `Invitation`, `Ticket`, `TicketMessage`, `Listing`, `ListingReply`, `Referral`, `Scheme`, `Event`, `Post`, `Enquiry`, `Category` |
| Legacy admin console | `/admin`, `/admin/{verify,m/[id],castes,categories,content,marketplace,networking,schemes,schemes/[id],support,support/[id],audit}`, `GET /admin/export` | `src/app/admin/**`. Guard: `requireAdmin()` (`Member.role === "admin"`) |

These are the only implementation of **directory, contact requests, referrals, marketplace, schemes, support tickets, invitations and the admin review workbench**. When a Figma module replaces one, migrate its behaviour and data. Never build a second version alongside it.

## C. Actual technical architecture

- **Stack** (`package.json`): Next.js **15.5.29** (App Router), React **19.1.0**, TypeScript strict, Tailwind CSS **v4** (CSS-first `@theme` in `src/app/globals.css`, no tailwind config), Prisma **6.19**, `qrcode` 1.5.4, `motion`, `server-only`. Dev dependencies: `tsx`, `@types/qrcode`.
- **Frontend:**
  - Server Components by default; `"use client"` only for interactive forms.
  - Route group `src/app/(member)` wraps member pages in `MemberShell` (`src/app/(member)/layout.tsx`, which calls `requireMember()`).
  - `src/components/PublicChrome.tsx` hides the public header and footer on portal prefixes.
  - UI comes only from `src/design/*`. Tokens and text styles are `t-*` utilities; the `.bdp` scope class applies.
- **Backend/API:**
  - Server actions live next to pages (`actions.ts`); domain logic is in `src/lib/*`; REST routes are in `src/app/api/*`.
  - Validation and privacy filtering happen on the server.
  - Validation errors return `{errors, values}` so React 19's post-action form reset keeps typed input. Selects are keyed on the echoed value.
- **Database:** `prisma/schema.prisma`, SQLite (`provider = "sqlite"`, `DATABASE_URL="file:./dev.db"`). The README plans PostgreSQL in production.
  - **Models:** Community, Category, Member, Otp, Session, Scheme, Event, Post, Enquiry, AuditLog, ApiUsage, Notification, ContactRequest, Invitation, Ticket, TicketMessage, Listing, ListingReply, Referral, Counter, Document, RecoveryRequest, DataRequest, Passport, Business, CatalogueItem.
  - Flexible member data is the JSON string in `Member.data`: `{ reg: {...form, docs, consentRecord}, bdp: { roles[], primaryRole, aspirations[], profiles: {[role]: {...}} } }`.
  - `Business.data` and `CatalogueItem.data` are JSON too; their types are in `src/lib/business.ts` and `src/lib/catalogue.ts`.
  - Schema changes use `npx prisma db push` (no migrations folder). **Restart `next dev` after every push**, otherwise the server keeps a stale client.
- **Authentication** (`src/lib/auth.ts`):
  - Mobile OTP: 6 digits, HMAC-hashed (`OTP_SECRET`), 10-minute TTL, 5 tries, 60-second resend gap, 5 per hour.
  - Session: httpOnly `becci_session` cookie; DB `Session` keyed by sha256 of the token; revocable per device.
  - Pending mobile numbers: httpOnly cookies `becci_otp_mobile` and `becci_mobile_change`.
  - Dev test OTP `1234` is accepted only when `APP_ENV !== "production"` **and** (`NODE_ENV=development` or `ALLOW_TEST_OTP=true`). See `testOtpEnabled()` in `src/lib/bdp.ts`.
- **Roles:** `Member.role` is `member` or `admin`. `requireAdmin()` exists. Category feature access is `can(m, feature)`. There is **no granular admin role/permission model yet** (Figma U7 needs one). Admin actions use `audit()` → `AuditLog`.
- **Files:**
  - `src/lib/upload.ts` handles uploads: PDF/JPG/PNG, ≤5 MB, magic-byte checked, random names.
  - Files are stored in `UPLOAD_DIR` (default `./uploads`, outside `public`).
  - Viewing: `/api/doc` is admin-only (certificates); `/api/media/{docId}` is owner-only images (logo, cover, catalogue photos).
  - No public file serving and no virus scanning yet.
- **Email:** `src/lib/email.ts` calls the Resend REST API (`RESEND_API_KEY`, `EMAIL_FROM`). Failures are logged and never thrown. There is no evidence of a live key.
- **SMS:** `src/lib/sms.ts` supports `SMS_PROVIDER` = `blacksms` | `msg91` | `fast2sms` (DLT). Codes are never logged. Not confirmed live.
- **Payments:** none. The `FEATURE_PAYMENTS` flag guards paid categories in the legacy `/app/actions.ts`, and Razorpay/Cashfree are only mentioned in comments.
- **QR:** `passportQrSvg`/`passportQrPng` in `src/lib/passport.ts`, using `qrcode`. The code encodes only the Passport URL (`PASSPORT_BASE_URL`, default `NEXT_PUBLIC_SITE_URL + /p`).
- **PDF:** not implemented.
- **Encryption:** AES-256-GCM in `src/lib/business-server.ts` (`encryptField`/`decryptField`). It throws in production without `DATA_ENCRYPTION_KEY`.
- **Environment variable names** (no values; see `.env.example`):
  - `DATABASE_URL`, `APP_ENV`, `ALLOW_TEST_OTP`, `OTP_SECRET`, `ADMIN_MOBILE`, `NEXT_PUBLIC_SITE_URL`;
  - `SMS_PROVIDER`, `SMS_API_KEY`, `SMS_SENDER_ID`, `SMS_DLT_TEMPLATE_ID_OTP`, `SMS_OTP_VAR`;
  - `RESEND_API_KEY`, `EMAIL_FROM`, `UPLOAD_DIR`, `PASSPORT_BASE_URL`, `DATA_ENCRYPTION_KEY`, `FEATURE_PAYMENTS`;
  - IDSpay: `IDSPAY_ENV` plus credential variables read in `src/lib/idspay.ts` (`IDSPAY_API_ID`, `IDSPAY_API_KEY`, per the file header).
- **Build/deploy:**
  - `npm run build` runs `scripts/prepare-db.mjs` (`prisma db push` plus the idempotent seed), then `next build`.
  - `next.config.ts` uses one CPU and no worker threads (Hostinger process limit) and sets security headers.
  - Hostinger staging deploys `main` (README "Staging"). `next build` **passes** on the working branch at this handover (0 errors; `<img>` warnings only).
- **Tests:** there is no unit-test framework beyond `tsx --test`.
  - `npm run test:passport` runs `scripts/test-passport-filter.ts` (17 privacy-filter tests).
  - Browser end-to-end tests run against `next dev` on `:3000`: `scripts/e2e-{registration,onboarding,dashboard,account,passport,business,catalogue}.cjs`.
  - Seed for the new-registrant fixture: `scripts/seed-e2e-new-registrant.cjs`.
  - Repeated sign-ins hit the OTP limit of 5 per hour. The business and catalogue tests clear `Otp` rows for the test numbers 9876500011/13 (dev DB only).

## D. Existing features — DO NOT REBUILD

1. **Preserve as-is** (completed and tested):
   - the design system (`src/design/*`, tokens);
   - registration, OTP, sign-in and recovery request;
   - roles, aspirations and role profiles;
   - shell, dashboard, completion, notifications, settings and verification;
   - the Business builder and Catalogue;
   - the Passport back-end and privacy filter.

   Improve them only through small fixes. Each has an end-to-end test; run it after any change.
2. **Must not be duplicated:**
   - auth (`src/lib/auth.ts`);
   - the Prisma schema (one file);
   - the design components;
   - the Passport filter (`src/lib/passport-filter.ts` is the **only** place that decides what a Passport shows; add new sections there with unit tests);
   - business and catalogue domain logic (`src/lib/business.ts`, `src/lib/catalogue.ts`);
   - field encryption;
   - legacy marketplace, referrals, directory and tickets (migrate them, never fork).
3. **Digital Passport, as distinct from the remaining work:**
   - **Done:** the data contract (`src/lib/passport-types.ts` = brief §5), the `Passport` table, slug/revoke, audience filtering, members-only/hidden states, QR, JSON API and the hub/config data. It is fed by profiles, the business and the catalogue.
   - **Not done:**
     - the screens S0–S6, being built externally to `docs/modules/PASSPORT_BRIEF.md`;
     - adoption and wiring to `src/lib/passport-actions.ts`;
     - PDF;
     - enquiry links;
     - public images;
     - marking the `Passport` nav item `ready:true`.
   - `getPassportView` returns `PassportLookup` (view / members-only / not-available). The external package was briefed against a stub; adapt its pages at adoption. Do **not** build a competing Passport UI while the package is pending (check `MODULE_QUEUE.md`).
4. **Needs testing:** all legacy B3 routes against the current schema. The registration and onboarding end-to-end tests need a fresh DB (they register 9876500011/12).

## E. Remaining roadmap (verified against code and Figma)

Priority: **P1** next, **P2** after P1, **P3** later.

| # | Module | Purpose | Member side | Admin side | Screens (Figma) | Reuse | API/DB | Acceptance criteria | Priority / dependencies |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Hours and locations | Where and when a business serves | Weekly hours, holidays, locations (never residential), service area | – | J1 12:711 / 37:3155; K1/K2 37:1981 / 12:1322 | `BizFrame`, `panel`, sections rail, `VisibilityMenu` | `Business.data.hours`, `.locations`; `passport-filter.ts` `hours`/`locations` | Saved per business; Passport shows only allowed entries; unit tests extended; e2e at 1440/390 | P1. Independent |
| 2 | Passport UI adoption + PDF | Members share their Passport | S0 hub, S1 configure, S2/S3 public/member view, S4 share, S5 QR, S6 PDF | – | page 11 (§F) | external package, `passport-actions.ts`, `/api/passport/qr` | `Passport.lastPdfAt/pdfPages` | Brief §10 acceptance list; PDF A4 with footer; nav `ready:true` | P1. Depends on the package; PDF can be prototyped first on `/p/[slug]/print` |
| 3 | Enquiries Q1–Q3 | Contact without exposing phone or email | Public enquiry form (rate-limited), inbox, detail, reply, status | Moderation and abuse handling | page 10: Q1 21:656/39:994, sent 21:735/39:1071, errors 21:770, Q2 21:832/39:1394, Q2+Q3 21:457, Q3 21:896 | legacy `Enquiry` model (inspect first), `Notification`, `email.ts` | `enquiryHref` in filter; catalogue `enquireHref` | Contact details never revealed until the member accepts; rate limit; email notification | P1. Independent of 1 |
| 4 | Privacy centre P1–P3 | One place to control visibility | Section defaults, field picker, hide-profile confirm | – | P1 20:16/39:1087, P2 20:447/39:1328, P3 21:965/39:834 | `VIS`, `VisibilityMenu`, `setPassportStatus/Audience` | Existing `*Vis` fields; `Passport.status/audience` | Every change reflected by `/api/passport/{slug}` | P2 |
| 5 | Digital presence N1 + Networking O1–O4 | Links and what members offer or seek | Links list and add sheet, offer/seek chips, availability, scope | Master lists (U4) | page 09: N1 13:9 / 37:4547, add 13:653; O1–O2 13:317 / 37:4388; O3 37:3838 / 13:541; O4 37:4101 / 13:585 | `Chip`, `VisibilityMenu` | New fields on `Member.data.bdp`; feed `presence`/`networking` (replace the current derivation) | Passport reflects choices; unit tests | P2 |
| 6 | Gallery L1/L2, documents I1, credentials M1 | Proof and portfolio | Albums, rate-card PDFs, credentials (self-declared) | Credential review later | page 08: L1 12:927/37:3257, L2 37:2249/24:3099, I1 37:1713/12:1258, M1 37:2537/12:1391 | `/api/upload`, `/api/media` | New tables or JSON; `credentials` in filter | Badges `self-declared` only; files private until scanning exists | P2. Public images need decision K4 |
| 7 | Admin U0–U7 | Review, verify, manage | – | MFA sign-in, dashboard, member search, masked record with reveal-with-reason, master data, moderation, audit log, admin users/roles | page 13: U0 23:2, U1 23:27, U2 23:178 / 44:2012, U3 23:343, U4 24:185, U5 24:355, U6 24:479, U7 24:594, U* 44:2087 | legacy `/admin/**` behaviour, `audit()` | **New role/permission model** (U7), reveal logging | Every admin action permission-checked and audited; Aadhaar never shown in lists; reveal requires a reason | P1 for the queues (recovery, data requests, category suggestions); P2 for the full restyle |
| 8 | Directory and discovery, contact requests, referrals, marketplace, schemes, support | Member value features | Exist in legacy `/app/*` | Legacy `/admin/*` | **No Figma frames in the approved file** | legacy code | legacy models | Needs design decision before restyle | P3. Design gap (§F) |
| 9 | Membership approval → category → payment | Activate membership | Category choice, fee | Approve/reject (legacy `/admin/verify`, `/admin/m/[id]`) | Not in Figma beyond statuses | legacy flow, `membershipLabel()` | `Category`, `FEATURE_PAYMENTS` | Payments blocked on gateway (⛔) | P2 |
| 10 | Opportunity engine, IndiaSales, marketplace v2, startup/manufacturing, financial integrations, Android/iOS | Future | – | – | none | `/api/v1` | – | – | P3 / 🔜 |

## F. Figma design handover

- **File:** "BECCI Digital Passport", key `y1VDrC77dlWtHoWtphn4qO`. Accessed through Figma MCP this session.
- **Pages:**
  - 00 Product Overview (0:1);
  - 01 Research & Audit (1:2);
  - 02 User Journeys (1:3);
  - 03 Information Architecture (1:4);
  - **04 BECCI Design System (1:5)**;
  - 05 Registration & Onboarding (1:6);
  - 06 Professional Profiles (1:7);
  - 07 Business Builder (1:8);
  - 08 Catalogue & Portfolio (1:9);
  - 09 Digital Presence & Networking (1:10);
  - 10 Privacy & Enquiries (1:11);
  - 11 Digital Passport (1:12);
  - 12 Member Dashboard (1:13);
  - 13 Administration (1:14);
  - 14 Responsive Variants (1:15);
  - 15 Prototype & States (1:16);
  - 16 Client Review & Sign-off (1:17).
- **Frame lists:**
  - `docs/figma/frame-inventory.txt` has every frame ID for pages 05–08 and 10–15.
  - Page 09 frames are in §E row 5.
  - `docs/figma/FIGMA_TO_CODE.md` maps implemented frames to routes and lists 22 recorded deviations.
  - Reference renders are in `docs/figma/frames/*.png`.
- **Implemented:** 05, 06, 07, and 08 frames H1–H4; 12 T1–T4 and R0.
- **Approved but not implemented:**
  - 08 J1, K1/K2, L1/L2, I1, M1;
  - all of 09 and 10;
  - 11 S0–S6 (external);
  - 13 U0–U7.
- **Design system (page 04):**
  - The variables are mirrored 1:1 as Tailwind tokens (`bg-bg-page`, `text-text-primary`, `border-border-strong`, `rounded-ds-md` and so on).
  - Text styles are `t-display-xl|l|m`, `t-quote`, `t-h1..h4`, `t-body-*`, `t-label-*`, `t-overline`, `t-caption`.
  - Elevations are `elev-overlay` and `elev-document`.
  - Icons are 57 Lucide-derived outlines at 1.75 stroke (`src/design/icon-data.ts`; sources in `src/design/figma-assets/icons/`).
  - Logos: `public/brand/becci-logo-{navy,white}.svg`. Never recolour.
- **Prototype:** page 15 holds states and variants used for interactions. Responsive rules are on page 14 (`25:2`): sidebar ≥1024, tab bar below; Passport rail becomes a bottom bar at 768; content max 1200 at 1920.
- **Design gaps (no approved frames):**
  - My profile (as one page);
  - directory/discovery;
  - contact requests;
  - referrals;
  - marketplace;
  - schemes;
  - support tickets;
  - membership category/payment;
  - opportunities;
  - email templates (proposed external package, `docs/EXTERNAL_DESIGN_PACKAGES.md`);
  - admin verification centre;
  - integrations settings.

  Do not invent these. Raise each as a design request, or reuse existing Figma patterns, and record that in `DECISIONS.md`.
- **Open design decisions:** Q2 (gold beyond the signature line) and Q4 (parent's name). See `DECISIONS.md`.

## G. Engineering and design rules (binding)

- **Domains:** `becci.in` stays untouched, including the public pages in this repo. The member portal goes to `member.becci.in` and the admin portal to `admin.becci.in`. There is one shared backend, DB and API, ready for future `/api/v1` mobile clients.
- **Visual identity:** premium and original. Midnight blue, sapphire, champagne gold (signature line only) and warm ivory, applied through tokens only and never hard-coded hex.
- **Interaction:**
  - Mobile-first.
  - Motion is 150–200 ms ease-out and purposeful, with `prefers-reduced-motion` respected.
  - AA contrast, visible focus, 44 px touch targets, 16 px inputs.
  - No generic SaaS look and no card-on-card nesting.
  - Approved Figma is preserved.
- **Privacy:**
  - Never expose Aadhaar, community certificates, DOB, parent name, residential address, private mobile/email, salary or PAN.
  - Filter on the server (`passport-filter.ts`); never hide on the client.
  - Registration numbers are encrypted at rest and masked in transit.
- **Aadhaar:** the requirement is to **submit an Aadhaar document** for membership review. That is **not** Aadhaar OTP authentication or UIDAI integration, and neither is authorised.
- **OTP:** production never accepts `1234`. OTP confirms a mobile number; it is not identity verification. No "Verified" badge without real verification.
- **Secrets:** env or the secret manager only. Never in Git, client bundles or logs.
- **One system:** no duplicate auth, database, API or design system.

## H. Integrations (evidence-based status)

| Integration | Code | Config names | Status | Missing |
|---|---|---|---|---|
| Email (Resend) | `src/lib/email.ts` | `RESEND_API_KEY`, `EMAIL_FROM` | Adapter only; no evidence of a live key | Verified domain, key, templates |
| OTP SMS | `src/lib/sms.ts` (blacksms, msg91, fast2sms) | `SMS_PROVIDER`, `SMS_API_KEY`, `SMS_SENDER_ID`, `SMS_DLT_TEMPLATE_ID_OTP`, `SMS_OTP_VAR` | Not confirmed live (README: Jio DLT pending) ⛔ | DLT header and template, provider key |
| Razorpay / payments | none (comments only); `FEATURE_PAYMENTS` flag | `FEATURE_PAYMENTS` | Not built ⛔ | Gateway choice, keys, webhook, receipts |
| IDSpay (CIN, GST, Udyam, DigiLocker) | `src/lib/idspay.ts`, `src/lib/verify.ts`, `src/app/api/verify/route.ts`, legacy `/join/aadhaar`, `/app/kyc`, `/admin/verify`; Postman collection `docs/postman/BECCI-IDSpay.postman_collection.json` | `IDSPAY_ENV`, `IDSPAY_API_ID`, `IDSPAY_API_KEY` (plus per-service overrides per the file) | Legacy flow only; README says endpoint and field mapping still need a real call. Not wired into the Figma registration or Business builder | Real-call validation, cost caps, mapping. Do not show "verified" until then |
| IndiaSales | none found | – | Not started | Spec |
| BECCI Opportunity Engine | none found | – | Not started | Spec |
| Document storage | `src/lib/upload.ts`, `/api/upload`, `/api/doc`, `/api/media/[id]` | `UPLOAD_DIR` | Local disk (Hostinger: outside the site folder) | Virus scan, public CDN for approved images, retention (Aadhaar retention OPEN) |
| QR | `src/lib/passport.ts` + `qrcode` | `PASSPORT_BASE_URL` | Working, tested | – |
| PDF | – | – | Not built | Renderer decision (§K) |
| Hostinger deploy | README "Staging", `.hostinger/site.json`, `scripts/prepare-db.mjs` | Hostinger Node env vars | Staging runs `main` (legacy) | Merge the working branch only with approval; DB is SQLite on disk |

## I. Development workflow for Antigravity

1. Inspect before changing:
   - `git log --oneline -15`;
   - `git status`;
   - read this file, `PROJECT_RULES.md`, `NEXT_SESSION.md` and `DECISIONS.md`.
2. Work on a **new branch from `claude/sleepy-sagan-ns1ovd`** (for example `antigravity/<module>`). Never commit to `main`. Never force-push. Never rewrite another agent's commits.
3. One agent per module at a time. Agree on file ownership before parallel work. Hot spots: `prisma/schema.prisma`, `src/lib/passport-filter.ts`, `src/design/shell.tsx`, `src/lib/member-view.ts`.
4. Reuse `src/design/*`, `BizFrame`/`panel` (`src/app/(member)/businesses/BizFrame.tsx`), existing actions and lib functions.
5. Follow Figma: fetch the frame with Figma MCP (`get_design_context`) before building, then record any deviation in `docs/figma/FIGMA_TO_CODE.md`.
6. Build complete flows: data, server action, UI, Passport/filter integration, completion section, nav `ready:true`.
7. Before each commit:
   - `npx tsc --noEmit`;
   - `npx eslint src --quiet`;
   - `npm run test:passport`;
   - the relevant `scripts/e2e-*.cjs` at 1440 and 390;
   - `npx next build` for larger milestones.
8. Commit per module, push, and update `PROJECT_STATUS.md`, `NEXT_SESSION.md`, `API_DATABASE.md` and `DECISIONS.md`.
9. Report blockers with exact file paths and reasons. Do not claim an integration works without a real provider response.

## J. Exact next actions (prioritised queue)

| Order | Task | Expected result | Routes / files | Depends on | Acceptance criteria | Parallel? |
|---|---|---|---|---|---|---|
| 1 | **J1 Operating hours + K1/K2 Locations and service area** | Business hours, locations and service area editable; Passport `hours`/`locations` filled | New `src/app/(member)/businesses/[id]/{hours,locations}/`; extend `BizData` in `src/lib/business.ts`; add the rail entries in `BizFrame.tsx`; extend `passport-filter.ts` plus `scripts/test-passport-filter.ts`; update `completionSections` in `src/lib/member-view.ts` (hours 5, locations 5) | Business builder (done) | Figma J1/K frames matched; no residential address ever emitted; unit and e2e tests at 1440/390 | Yes. Separate from 2 and 3 except the shared `passport-filter.ts` (coordinate) |
| 2 | **Admin queues for RecoveryRequest, DataRequest, category suggestions** | Officers can resolve the requests members already create | Under the existing `/admin` (legacy guard `requireAdmin`) or a new Figma-styled `/admin/requests` following U5; new actions with `audit()` | none | Each action permission-checked and audited; member notified (`Notification`, `sendEmail`); the old mobile only changes after officer approval | Yes. Fully independent |
| 3 | **Enquiries Q1–Q3** | Public enquiry form on the Passport and catalogue items; member inbox | `/p/[slug]/enquire` (or as in Figma), `(member)/enquiries/**`; inspect the legacy `Enquiry` model first; set `enquiryHref` in `passport-filter.ts`; nav `ready:true` | Passport routes (coordinate with package adoption) | Rate-limited; visitor contact stored privately; member's phone and email never shown; e2e test | Partly. The Passport public route belongs to the external package; build the inbox and form components first |
| then | Adopt the Passport package and add PDF (§E row 2) when delivered; Privacy centre; presence/networking; gallery, documents and credentials; admin U0–U7 restyle | – | see §E | – | – | – |

## K. Known risks and unresolved decisions

- **Duplicate implementation:**
  - legacy `/app` and `/admin` against Figma modules (migrate, don't fork);
  - the Passport UI (external package pending; don't build one);
  - the legacy `Enquiry` and `ContactRequest` models against new enquiries (decide reuse before coding).
- **Database:**
  - SQLite with `db push` and no migrations; the README plans Postgres. The switch needs a decision and a migration plan.
  - JSON columns (`Member.data`, `Business.data`, `CatalogueItem.data`) have no DB-level validation; keep the TypeScript types in `src/lib/*` authoritative.
  - Several agents editing `schema.prisma` at once will conflict.
- **Auth:**
  - two sign-in entry points exist: legacy `/login`, `/join` and Figma `/sign-in`, `/register`. Both use `src/lib/auth.ts`, so keep it that way.
  - Admin uses the same session and `role` flag; MFA (U0) and granular permissions (U7) are not built.
- **Figma mismatch:** deviations 1–22 in `FIGMA_TO_CODE.md`, plus the design gaps in §F.
- **Deployment:**
  - staging deploys `main` (legacy). Merging the working branch changes staging; get approval.
  - Production needs `DATA_ENCRYPTION_KEY`, `OTP_SECRET` and `APP_ENV=production`; `ALLOW_TEST_OTP` must be unset.
  - Domain routing for `member.`/`admin.` is not configured. Do not change DNS without approval.
- **Privacy exposure:**
  - Public file serving does not exist (logo, catalogue and gallery images are owner-only). K4: decide on file checking and public serving before showing any image on the Passport.
  - Aadhaar document retention is OPEN.
  - Admin "reveal with reason" (U3) is not built; legacy `/admin/m/[id]` shows the certificate to any admin.
- **Integrations:**
  - SMS DLT, Resend domain, IDSpay mapping and the payment gateway are all unconfirmed.
  - The PDF renderer is undecided: Chromium on Hostinger may be impossible on shared hosting; alternatives are server-side `@react-pdf` or an external service. Record the decision.
- **Git:** this branch is far ahead of `main`. External packages must branch from `claude/sleepy-sagan-ns1ovd`. `packages-inbox/` is gitignored for zip deliveries.
- **Open client decisions** (`DECISIONS.md`):
  - Q4 parent name;
  - Q2 gold usage;
  - Aadhaar retention;
  - recovery response time;
  - completion weights (T2 and business);
  - the business category taxonomy.

## L. Git state at handover (verified)

- Branch `claude/sleepy-sagan-ns1ovd`, tracking `origin/claude/sleepy-sagan-ns1ovd`.
- Code head before this document: `7f9477a` ("Catalogue from Figma H1–H4, feeding the Passport"). This handover adds one docs commit (plus a two-line unused-import cleanup in `ProductDrawer.tsx`) on top. The final hash is reported in the session summary and visible in `git log`.
- Working tree clean before this commit. No staged, untracked or experimental files.
- Ignored (local only, intentionally not in Git): `.env`, `.next/`, `node_modules/`, `prisma/dev.db`, `uploads/`, `next-env.d.ts`, `tsconfig.tsbuildinfo`, `packages-inbox/`.
- Checks run for this handover:
  - `npx tsc --noEmit` ✅;
  - `npx eslint src --quiet` ✅;
  - `npm run test:passport` 17/17 ✅;
  - `npx next build` ✅;
  - e2e `business`, `catalogue`, `dashboard`, `passport` ✅, and `account` ✅ earlier in the same session.
- Not re-run: `e2e-registration` and `e2e-onboarding` (need a fresh DB).
- Assumptions:
  - Legacy B3 routes still work. They were not re-tested this phase.
  - IDSpay credential variable names are taken from the `src/lib/idspay.ts` header comment.
