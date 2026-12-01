# BECCI MBG — 120-Feature Implementation Audit

**Audited against:** `origin/claude/sleepy-sagan-ns1ovd` (`1204126`) + unmerged `antigravity/*` branches (`hours-locations`, `networking-community`, `opportunity-engine`, `innovation-hub`, `marketplace`, `mobile-pwa`).  
**Statuses:** `Complete and tested` · `Implemented but incomplete` · `Partially implemented` · `Not implemented` · `Deferred to future AI programme`.

---

## A. Member Web Application (1–51)

| # | Feature | Existing Route / Component | Existing DB Model / API | Status | Remaining Work | Dependencies | Phase | Acceptance Criteria |
|---|---|---|---|---|---|---|---|---|
| 1 | Member Registration | `/register`, `/register/details`, `/register/complete` | `Member`, `Document`, `Community`, `POST /api/upload` | Complete and tested | None for MVP (Q4 parent-name policy open) | `src/app/register/actions.ts` | P1 | Registration + doc upload + ID issued |
| 2 | OTP/Email Authentication | `/sign-in`, `/verify-otp`, `/account-recovery` | `Otp`, `Session`, `RecoveryRequest`, `src/lib/auth.ts` | Implemented but incomplete | Live SMS DLT credentials; optional email OTP login; admin recovery queue | SMS provider (`sms.ts`) | P1 | OTP login works; no dev `1234` in prod |
| 3 | Member Onboarding | `/onboarding/{profession,aspirations,[role]}` | `Member.data.bdp` | Complete and tested | None | `src/lib/profiles.ts` | P1 | Multi-role + autosave + hand-off |
| 4 | Member Profile | `/onboarding/[role]` (edit), `/profile/completion` | `Member.data.bdp` | Partially implemented | Unified `/profile` view (`NAV` currently `Soon`) | `shell.tsx` | P1 | View & edit member profile from `/profile` |
| 5 | Business Profile | `/businesses/**` (G0–G6, H1–H4) + `antigravity/hours-locations` | `Business`, `CatalogueItem`, `src/lib/business*.ts` | Complete and tested | Merge `antigravity/hours-locations`; L1/L2/I1/M1 later | `BizFrame.tsx` | P1 | Business, catalogue, hours & locations saved |
| 6 | Digital Business Card | `src/lib/passport*.ts` (UI awaited from external package) | `Passport`, `GET /api/passport/{slug,me}` | Partially implemented | Adopt Passport UI (`/p/[slug]`, `/passport`) | External Passport UI | P1 | Public/member-only Passport card renders |
| 7 | Custom Business Card URL | `src/lib/passport.ts`, `passport-actions.ts` | `Passport.slug`, `regeneratePassportLink()` | Complete and tested | Wire UI controls when Passport UI lands | `Passport` | P1 | Unique slug live; revoke invalidates old link |
| 8 | QR Code Generation | `passportQrSvg` / `passportQrPng` | `GET /api/passport/qr` | Complete and tested | Render in Passport S5 UI | `qrcode` | P1 | SVG/PNG QR encodes only Passport URL |
| 9 | vCard Download | None | None | Not implemented | Add `GET /api/passport/[slug]/vcard` filtered by `passport-filter.ts` | `passport-filter.ts` | P1 | `.vcf` downloads without private fields |
| 10 | Member Directory | Legacy `/app/directory`; Figma `/networking` (`antigravity/networking-community`) | `Member`, `ContactRequest`, `src/lib/networking.ts` | Implemented but incomplete | Merge `antigravity/networking-community` into integration branch | `ContactRequest` | P1 | Searchable directory, privacy-filtered |
| 11 | Business Directory | `/marketplace?tab=suppliers` (`antigravity/marketplace`) | `Business`, `src/lib/marketplace*.ts` | Implemented but incomplete | Merge `antigravity/marketplace` | `Business` | P1 | Browse & filter member businesses |
| 12 | Advanced Search | Search + filters on `/networking`, `/marketplace`, `/opportunities` | Server/client filtering | Implemented but incomplete | Merge branches; add multi-facet filter polish | P1 branches | P1 | Filter by role, category, state/district |
| 13 | Business Discovery | `/marketplace`, `/networking`, `/innovation-hub` | `Business`, `CatalogueItem`, `Passport` | Implemented but incomplete | Merge branches | `Business`, `CatalogueItem` | P1 | Discover businesses & items safely |
| 14 | Saved Connections | `/networking?tab=connections` (`antigravity/networking-community`) | `ContactRequest` | Implemented but incomplete | Merge `antigravity/networking-community` | `ContactRequest` | P1 | Send, accept, decline, revoke connections |
| 15 | Private Notes | None | None | Not implemented | Add per-connection private notes (member-only) | `ContactRequest` / `Member.data` | P2 | Owner-only notes saved & hidden from peers |
| 16 | Follow-up Reminders | None | None | Not implemented | Add reminder date/note on connections & referrals | `Referral` / `Member.data` | P2 | Due reminders surfaced on dashboard/referrals |
| 17 | Referral Creation | Legacy `/app/networking`; `/networking?tab=collaborate` | `Referral`, `src/lib/referrals.ts` | Partially implemented | Build Signature Feature 2 `/referrals` UI | `Referral` | P2 | Submit referral with prospect & details |
| 18 | Referral Management | Legacy `/app/networking` | `Referral` | Partially implemented | Dedicated `/referrals` inbox & outbox | `Referral` | P2 | View & manage referrals given/received |
| 19 | Referral Tracking | `src/lib/referrals.ts` | `Referral.status`, `ackAt`, `closedAt` | Partially implemented | Visual 7-stage lifecycle tracker + status history | `Referral` | P2 | Full lifecycle progress visible per referral |
| 20 | Referral Status Updates | `updateReferral` (`src/app/app/networking/actions.ts`) | `Referral`, `NEXT` state machine | Partially implemented | Port to `(member)/referrals` with audit log per step | `Referral`, `AuditLog` | P2 | Every transition validated & audited |
| 21 | Business Closure Tracking | `Referral.confirmedValue`, `orders`, `WON`, `CLOSED` | `Referral` | Partially implemented | Record closure value, orders, rating, feedback in `/referrals` | `Referral` | P2 | Closure value & status recorded cleanly |
| 22 | Referral History | Legacy `/app/networking` | `Referral` | Partially implemented | Filterable history & timeline in `/referrals` | `Referral` | P2 | Past closed/won/lost referrals searchable |
| 23 | One-to-One Meetings | None | None | Not implemented | Add 1:1 meeting model/store + `/meetings` | `Member` | P2 | Members schedule & track 1:1 meetings |
| 24 | Meeting Requests | None | None | Not implemented | Request/accept/reschedule 1:1 meeting flow | Meeting store | P2 | Request sends notification; peer accepts |
| 25 | Meeting Scheduling | None | None | Not implemented | Date, time, mode (in-person/online), agenda | Meeting store | P2 | Validated schedule saved & notified |
| 26 | Meeting Calendar | None (public `Event` list only) | `Event` | Not implemented | Member calendar list of chapter + 1:1 meetings | `Event`, Meeting store | P2 | Chronological upcoming meetings view |
| 27 | Meeting RSVP | None | `Event` | Not implemented | RSVP (Going/Maybe/Decline) for chapter meetings | `Event` | P2 | RSVP persisted & visible to chapter admin |
| 28 | QR Attendance | None | None | Not implemented | Check-in QR token per meeting + scan/confirm route | `Event`, `qrcode` | P3 | Member scans/checks in; attendance recorded |
| 29 | Visitor Invitations | Legacy `/app/invite` | `Invitation` | Partially implemented | Port to `(member)` portal + link to chapter meetings | `Invitation` | P3 | Invite external visitor with unique token |
| 30 | Visitor Management | Legacy `/app/invite` | `Invitation` | Partially implemented | Track invited, attended, applied, activated visitors | `Invitation`, `Member` | P3 | Visitor status pipeline visible |
| 31 | Visitor Follow-up | None | `Invitation` | Not implemented | Follow-up notes & reminders for chapter visitors | `Invitation` | P3 | Member/admin records visitor follow-up |
| 32 | Chapter Feed | `/networking?tab=communities` (`antigravity/networking-community`) | `Post` (`COMMUNITY:*`) | Implemented but incomplete | Scope by formal `Chapter` once P3 hierarchy lands | `Chapter` | P3 | Chapter members post & view feed |
| 33 | Announcements | Public `/news`; `/admin/content` | `Post` (`NEWS`) | Partially implemented | Member portal chapter/national announcements banner/list | `Post` | P3 | Members see targeted announcements |
| 34 | Direct Messaging | `ListingReply` / `ContactRequest` notes only | `ListingReply` | Not implemented | Basic 1:1 thread between connected members | `ContactRequest` | P3 | Connected members exchange messages |
| 35 | Notifications | `/notifications` (+ filters on `antigravity/mobile-pwa`) | `Notification` | Complete and tested | Merge `antigravity/mobile-pwa` enhancements | `Notification` | P3 | Read/unread, categories, deep links |
| 36 | Notification Preferences | `/settings/communication` (+ `PushSetup` on `mobile-pwa`) | `Member.data.reg.consentComms`, `bdp.pushPrefs` | Implemented but incomplete | Merge `antigravity/mobile-pwa` | `Member.data` | P3 | Opt-in email/SMS/push categories saved |
| 37 | Member Leaderboard | Legacy `/app/networking` | `Referral` (`verified: true`) | Partially implemented | Port verified leaderboard to `(member)/referrals` & `/networking` | `Referral` | P3 | Ranks only admin-verified referral business |
| 38 | Learning Centre | Public `/knowledge` | `Post` (`KNOWLEDGE`) | Partially implemented | Member `/learning` hub | Course store | P5 | Browse published courses & guides |
| 39 | Online Courses | None | None | Not implemented | Practical Course + Module reader | Course store | P5 | View structured course modules |
| 40 | Learning Progress | None | None | Not implemented | Track module completion per member | Course store | P5 | Progress % and completion recorded |
| 41 | Membership Dues | `Category.fee` | `Category` | Not implemented | Calculate & display member's category dues | `Category`, `Member` | P4 | Accurate fee & due date shown |
| 42 | Membership Renewal | None | `Member.status` (`EXPIRED`) | Not implemented | Renewal checkout & status update | Razorpay / Ledger | P4 | Member initiates renewal |
| 43 | Payment History | None | None | Not implemented | Ledger view of member's transactions | Payment ledger | P4 | Lists paid/failed/refunded entries |
| 44 | Digital Receipts | None | None | Not implemented | Printable/downloadable receipt per verified payment | Payment ledger | P4 | Receipt number, GST/org details, amount |
| 45 | Business Growth Dashboard | `/dashboard` (basic) | `Member`, `Business`, `Referral` | Partially implemented | Add referral & business growth metrics widget | `Referral` | P6 | Real DB metrics only (no fake numbers) |
| 46 | Referral Performance Analytics | Legacy `/app/networking` (counts) | `Referral` | Partially implemented | Funnel, conversion rate, verified ₹ charts | `Referral` | P6 | Accurate SQL aggregates |
| 47 | Networking Activity Statistics | None | `ContactRequest`, `Referral`, `Listing` | Not implemented | Connections, 1:1s, referrals, enquiries summary | P1–P3 data | P6 | Real activity counts over time |
| 48 | Member Engagement History | `/notifications` (partial) | `AuditLog`, `Notification` | Partially implemented | Timeline of member milestones & participation | `AuditLog` | P6 | Chronological engagement log |
| 49 | Account Settings | `/settings/**` | `Member`, `Session`, `DataRequest` | Complete and tested | None | `settings/actions.ts` | P1 | Mobile OTP change, email, devices, export, delete |
| 50 | Privacy Settings | `VisibilityMenu` per field; `/settings/privacy` `Soon` | `Member.data`, `Business.data`, `Passport` | Partially implemented | Build P1–P3 Privacy Centre at `/settings/privacy` | `passport-actions.ts` | P1 | Central visibility & Passport hide controls |
| 51 | Support Centre | Legacy `/app/support/**` | `Ticket`, `TicketMessage` | Complete and tested (legacy) | Restyle onto Figma `(member)/support` | `Ticket` | P5 | Create, reply, track support tickets |

---

## B. Admin Web Application (52–96)

| # | Feature | Existing Route / Component | Existing DB Model / API | Status | Remaining Work | Dependencies | Phase | Acceptance Criteria |
|---|---|---|---|---|---|---|---|---|
| 52 | Admin Dashboard | Legacy `/admin` | `Member`, `AuditLog`, `Ticket`, `Listing`, `Document` | Complete and tested (legacy) | Restyle to Figma U1; wire `RecoveryRequest`/`DataRequest` | `requireAdmin()` | P1 | Operations overview & pending queues |
| 53 | Member Management | Legacy `/admin`, `/admin/m/[id]` | `Member` | Complete and tested (legacy) | Restyle to Figma U2/U3 with reveal-with-reason | `Member` | P1 | Search, filter, inspect member records |
| 54 | Member Approval | Legacy `/admin/m/[id]` (`setStatus`) | `Member.status`, `recognitionBasis` | Complete and tested (legacy) | Keep snapshot logic; restyle to U3 | `Member`, `Community` | P1 | Approve/reject/clarify with required note & audit |
| 55 | Member Verification | Legacy `/admin/verify`, `src/lib/verify.ts` | `ApiUsage`, `Member.data.verifications` | Implemented but incomplete | Confirm live IDSpay credentials; never fake verified | IDSpay env/API | P1 | Real verification logged & audited |
| 56 | Member Activation/Suspension | `setStatus` (`ACTIVE`, `HOLD`, `CANCELLED`) | `Member.status`, `Session.revokedAt` | Complete and tested (legacy) | Restyle to U3 | `Member`, `Session` | P1 | Suspend/cancel revokes sessions & updates Passport |
| 57 | Chapter Management | None | `STATES` (`TG`/`AP`) | Not implemented | `Chapter` model + `/admin/chapters` CRUD | Hierarchy spec | P3 | Create/assign chapters under districts/cities |
| 58 | Regional Management | `STATES`, `DISTRICTS`, `Community` | `Community` | Partially implemented | National → State → District → City hierarchy | `Chapter` | P3 | Regional rollups & filtering |
| 59 | Leadership Management | None | None | Not implemented | Assign Chapter President/VP/Secretary roles | `Chapter`, `Member` | P3 | Leadership terms & permissions enforced |
| 60 | Role-Based Access Control | `requireAdmin()` (`Member.role === "admin"`) | `Member.role` | Partially implemented | Granular admin roles (Figma U7) | `Member` / AdminRole | P1 | Role checked server-side on every admin action |
| 61 | Permission Management | None (member `can(m, feature)` only) | `Category.features` | Not implemented | Admin permission matrix UI & enforcement | RBAC (#60) | P1 | Super-admin assigns granular permissions |
| 62 | Category Master | Legacy `/admin/categories` + `TAXONOMY` | `Category`, `src/lib/business.ts` | Implemented but incomplete | Admin queue for business `suggested` categories | `Business.data.suggested` | P1 | Manage membership & business categories |
| 63 | Membership Plan Management | Legacy `/admin/categories` | `Category` (`name`, `fee`, `features`) | Complete and tested (legacy) | Restyle to U4; add billing cycle/duration | `Category` | P1 | Plans & feature entitlements enforced |
| 64 | Referral Monitoring | None (only `confirmedValue > 0` in `/admin/networking`) | `Referral` | Partially implemented | Full referral list & stage filter in `/admin/referrals` | `Referral` | P2 | Officers monitor all referral stages |
| 65 | Referral Verification | Legacy `/admin/networking` | `Referral.verified` | Complete and tested (legacy) | Integrate into `/admin/referrals` with audit | `Referral` | P2 | Verify/unverify referrals cleanly |
| 66 | Business Closure Verification | Legacy `/admin/networking` | `Referral.confirmedValue`, `verified` | Partially implemented | Check both sides / attach note before verifying | `Referral` | P2 | Verified closures drive public totals |
| 67 | Referral Reports | None | `Referral` | Not implemented | Chapter/member referral summary + CSV export | `Referral` | P2 | Accurate counts & verified ₹ totals |
| 68 | Visitor Management | None | `Invitation` | Not implemented | Admin view of all chapter visitors | `Invitation` | P3 | Filter visitors by chapter/status |
| 69 | Visitor Conversion Tracking | `STAGE()` in `/app/invite` | `Invitation`, `Member` | Partially implemented | Admin conversion funnel report | `Invitation`, `Member` | P3 | Invited → Attended → Joined metrics |
| 70 | Meeting Management | `/admin/content` (`Event` create/delete) | `Event` | Partially implemented | Chapter/1:1 meeting management UI | `Event` | P2 | Create/edit/cancel meetings |
| 71 | RSVP Management | None | `Event` | Not implemented | View & manage meeting RSVPs | `Event` + RSVP store | P2 | Attendance list & headcount |
| 72 | Attendance Management | None | None | Not implemented | Mark/override member & visitor attendance | Meeting store | P3 | Attendance recorded with timestamp & actor |
| 73 | QR Attendance Verification | None | None | Not implemented | Verify QR check-ins at meeting | Meeting store | P3 | Validated check-in audited |
| 74 | Finance Dashboard | None | None | Not implemented | Revenue, dues, refunds summary | Payment ledger | P4 | Real ledger totals only |
| 75 | Membership Fee Management | `Category.fee` | `Category` | Partially implemented | Fee schedules, tax/GST config | `Category` | P4 | Fees configurable per plan |
| 76 | Dues Management | None | None | Not implemented | Pending/overdue dues list + reminders | Dues/Ledger | P4 | Accurate due status per member |
| 77 | Razorpay Integration | `FEATURE_PAYMENTS` flag only | None | Not implemented | Orders, Checkout, webhook signature verification | Razorpay keys (`env`) | P4 | Real Razorpay test/live signature verified |
| 78 | Payment Verification | None | None | Not implemented | Server-side signature & webhook verification | Razorpay (#77) | P4 | Never trust client-only status |
| 79 | Payment Ledger | None | None | Not implemented | Immutable `Payment` ledger table | `prisma/schema.prisma` | P4 | Every payment attempt & state logged |
| 80 | Invoice Generation | None | None | Not implemented | Sequential invoice numbers + PDF/HTML view | `Counter`, Ledger | P4 | Unique invoice per payment |
| 81 | Receipt Generation | None | None | Not implemented | Receipt after verified payment only | Ledger | P4 | Receipt matches verified payment |
| 82 | Refund Management | None | None | Not implemented | Admin-initiated refund via Razorpay + audit | Razorpay, `AuditLog` | P4 | Refund status synced & audited |
| 83 | Failed Payment Management | None | None | Not implemented | Retry/reconcile failed transactions | Ledger | P4 | Failed attempts visible with reason |
| 84 | Payment Reconciliation | None | None | Not implemented | Match gateway settlements with ledger | Ledger | P4 | Discrepancies flagged |
| 85 | Chapter Financial Reports | None | None | Not implemented | Chapter-wise dues & collections export | Ledger, `Chapter` | P4 | Accurate chapter totals |
| 86 | Learning Course Management | None | None | Not implemented | Admin CRUD + publish/unpublish courses | Course store | P5 | Draft/published courses managed |
| 87 | Learning Module Management | None | None | Not implemented | Orderable modules/lessons per course | Course store | P5 | Add/edit/reorder modules |
| 88 | Member Learning Progress | None | None | Not implemented | Admin completion overview | Progress store | P5 | View completion rates |
| 89 | Announcement Management | `/admin/content` (`Post`) | `Post` | Partially implemented | Targeted national/chapter announcements | `Post` | P3 | Publish/archive announcements |
| 90 | Notification Management | `notify()` helper only | `Notification` | Partially implemented | Admin broadcast/targeted notification tool | `Notification`, `email.ts` | P3 | Audited notification dispatch |
| 91 | Messaging Moderation | `/admin/marketplace` (`Listing`) | `Listing`, `Post` | Partially implemented | Moderate reported discussions/messages | `Post`, `AuditLog` | P3 | Hide/warn/audit inappropriate content |
| 92 | Support Ticket Management | Legacy `/admin/support/**` | `Ticket`, `TicketMessage` | Complete and tested (legacy) | Restyle to Figma U5; add assignment | `Ticket` | P5 | Reply, status, priority, SLA tracking |
| 93 | Admin Audit Centre | Legacy `/admin/audit` | `AuditLog` | Complete and tested (legacy) | Filter by actor/action/date (Figma U6) | `AuditLog` | P5 | Searchable immutable audit log |
| 94 | Activity Logs | `AuditLog` | `AuditLog` | Complete and tested | Surface in U6 Audit Centre | `AuditLog` | P5 | All sensitive mutations logged |
| 95 | Data Export | `GET /admin/export` | `Member` | Complete and tested (legacy) | Add chapter/referral/finance CSV exports | `requireAdmin()` | P5 | Permission-checked CSV/JSON export |
| 96 | System Configuration | Env vars only | None | Not implemented | Read-only status & non-secret config UI | `requireAdmin()` | P5 | Shows integration readiness safely |

---

## C. Business Intelligence (97–106)

| # | Feature | Existing Route / Component | Existing DB Model / API | Status | Remaining Work | Dependencies | Phase | Acceptance Criteria |
|---|---|---|---|---|---|---|---|---|
| 97 | Referral Intelligence | None | `Referral` | Not implemented | Rule-based conversion & value analytics | `Referral` | P6 | Transparent SQL metrics (no AI) |
| 98 | Business Growth Intelligence | None | `Business`, `Referral`, `CatalogueItem` | Not implemented | Rule-based growth trends | P1–P4 data | P6 | Real DB aggregations |
| 99 | Member Engagement Scoring | None | `Referral`, `Session`, `ContactRequest` | Not implemented | Transparent weighted activity score (non-AI) | P1–P3 data | P6 | Formula documented; no black-box AI |
| 100 | Chapter Performance Analytics | None | `Chapter`, `Referral`, `Member` | Not implemented | Chapter comparison tables & charts | `Chapter` | P6 | Chapter-isolated metrics |
| 101 | Business Opportunity Intelligence | `/opportunities` (`antigravity/opportunity-engine`) | `Scheme`, `src/lib/match.ts` | Partially implemented | Rule-based scheme/tender match summaries (AI deferred) | `Scheme` | P6 | Rule-based matching only |
| 102 | Leadership Intelligence Centre | None | `Chapter`, `Referral`, `AuditLog` | Not implemented | Officer & chapter health dashboard | P3 + P6 | P6 | Accurate leadership KPIs |
| 103 | Financial Intelligence | None | Payment ledger | Not implemented | Dues collection & renewal rate charts | P4 ledger | P6 | Real ledger aggregates |
| 104 | Smart Alerts | None | `Notification` | Not implemented | Rule-based threshold alerts (overdue dues, stale referrals) | P2–P4 data | P6 | Deterministic rule triggers |
| 105 | Member Retention Analytics | None | `Member.status`, `Session` | Not implemented | Renewal & churn cohort counts (predictive AI deferred) | `Member`, P4 | P6 | Historical retention rates |
| 106 | Advanced Reports | None | All models | Not implemented | Filterable report views + CSV export | P1–P5 data | P6 | Exportable verified reports |

---

## D. Shared Platform (107–120)

| # | Feature | Existing Route / Component | Existing DB Model / API | Status | Remaining Work | Dependencies | Phase | Acceptance Criteria |
|---|---|---|---|---|---|---|---|---|
| 107 | Shared Authentication | `src/lib/auth.ts` | `Member`, `Otp`, `Session` | Complete and tested | Add admin MFA (U0) | `OTP_SECRET` | P1 | Single httpOnly `becci_session` |
| 108 | Shared Backend and APIs | `src/lib/*`, `src/app/api/*`, server actions | Prisma + Next.js | Complete and tested | Add `/api/v1/*` for mobile apps later | `src/lib/*` | P1 | Single backend for member + admin |
| 109 | Shared Database | `prisma/schema.prisma` | SQLite (dev) / PostgreSQL (prod plan) | Complete and tested | Plan Postgres migration before prod | Prisma 6 | P1 | Single schema, no duplicate DBs |
| 110 | Chapter-Level Data Isolation | None | None | Not implemented | Add `chapterId` scoping helper for chapter admins | `Chapter` | P1/P3 | Chapter admin sees only own chapter |
| 111 | Email Integration | `src/lib/email.ts` | Resend REST API | Implemented but incomplete | Configure verified domain & `RESEND_API_KEY` | Resend account | P7 | Real email delivery verified |
| 112 | SMS/WhatsApp Integration | `src/lib/sms.ts` | BlackSMS/MSG91/Fast2SMS | Implemented but incomplete | Complete Jio DLT + live SMS test; WhatsApp adapter | DLT & provider | P7 | Real OTP SMS delivered |
| 113 | Push Notification Infrastructure | `PushSetup.tsx` (`antigravity/mobile-pwa`) | `Member.data.bdp.pushPrefs` | Partially implemented | Add `PushSubscription` table + VAPID sender | VAPID keys | P7 | Background Web Push verified |
| 114 | File and Document Management | `src/lib/upload.ts`, `/api/{upload,doc,media}` | `Document` | Complete and tested | Add virus scan & public CDN policy (K4) | `UPLOAD_DIR` | P1 | Private docs owner/admin only |
| 115 | Audit Logging | `audit()` in `src/lib/auth.ts` | `AuditLog` | Complete and tested | Ensure all new admin/referral actions call `audit()` | `AuditLog` | P1 | Every sensitive action logged |
| 116 | Security and Session Management | `src/lib/auth.ts`, `/settings/devices`, `next.config.ts` | `Session` | Complete and tested | Keep `APP_ENV=production` OTP guard | `OTP_SECRET` | P1 | Device revocation & headers active |
| 117 | Database Backup and Recovery | None | SQLite on disk | Not implemented | Automated backup script & restore test | Host/Postgres | P7 | Backup & restore verified |
| 118 | Error Monitoring | Console logs only | None | Not implemented | Structured error reporting / Sentry hook | Error sink | P7 | Unhandled errors captured safely |
| 119 | Responsive Web Design | `src/design/*`, `src/app/globals.css` | Tailwind v4 | Complete and tested | Test every new phase at 390px & 1440px | Playwright | P1 | Zero horizontal scroll on 390px |
| 120 | API Documentation | `API_DATABASE.md` | – | Complete and tested | Maintain `docs/MBG_API_DOCUMENTATION.md` per phase | All APIs | P1 | Accurate routes, inputs & auth notes |
