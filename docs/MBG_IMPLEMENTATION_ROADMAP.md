# BECCI MBG — 7-Phase Implementation Roadmap

**Base branch:** `claude/sleepy-sagan-ns1ovd` (`1204126`)  
**Public site (`becci.in`):** Untouched across all phases.

## Branch Reconciliation Sequence (Before Phase 1 Coding)
Six Antigravity branches already exist off `1204126`:
1. `antigravity/hours-locations` (`8420ff2`) — Operating hours (J1) + Locations & service area (K1/K2) + Passport filter.
2. `antigravity/networking-community` (`f038ad2`) — `/networking` (Discover, Connections, Communities, Collaborate, Referrals).
3. `antigravity/opportunity-engine` (`cd63858`) — `/opportunities` + `/admin/opportunities`.
4. `antigravity/innovation-hub` (`b13508a`) — `/innovation-hub` (Phase 3 modular foundation).
5. `antigravity/marketplace` (`4422908`) — `/marketplace` + `/admin/marketplace`.
6. `antigravity/mobile-pwa` (`8aa0a18`) — PWA (`manifest.ts`, `sw.js`, `/offline`), mobile nav, push prefs, `UploadTile`, `ShareButton`.

**Recommended integration order:** Merge `hours-locations` → `mobile-pwa` → `networking-community` → `marketplace` → `opportunity-engine` → `innovation-hub` into `claude/sleepy-sagan-ns1ovd` (only `src/design/shell.tsx`, `PROJECT_STATUS.md`, and `API_DATABASE.md` have minor additive overlaps).

---

## Phases, Scope & Estimated Effort

| Phase | Scope (Feature #s) | Key Deliverables | Est. Effort | Assumptions / Dependencies |
|---|---|---|---|---|
| **Phase 0** | Audit & Foundation | `MBG_IMPLEMENTATION_AUDIT.md`, `ROADMAP.md`, `FEATURE_TRACKER.md`, `DATABASE_ARCHITECTURE.md`, `TESTING_STRATEGY.md` | Done | Read-only inspection of `1204126` + 6 branches |
| **Phase 1** | Identity & Business Infra (1–14, 49–50, 52–56, 60–63, 107–110, 114–116, 119–120) | Reconcile P1 branches; **Signature Feature 1** Passport adoption + `/api/passport/[slug]/vcard`; `/profile`; Privacy Centre (`/settings/privacy`); Admin queues (`RecoveryRequest`, `DataRequest`, category suggestions); Granular RBAC (U7) | 3–4 days | External Passport UI package delivered; branch merges approved by Claude |
| **Phase 2** | Networking & Referrals (15–27, 64–67, 70–71) | **Signature Feature 2** Referral-to-Business Growth Tracker (`/referrals` + `/admin/referrals` + chapter totals); private notes & follow-up reminders; 1:1 Meetings, scheduling, calendar & RSVP | 3–4 days | `Chapter` stub or district-based grouping ready; schema additions approved |
| **Phase 3** | Meetings, Visitors & Chapters (28–37, 57–59, 68–69, 72–73, 89–91) | `Chapter` hierarchy (National → State → District → City → Chapter) & chapter isolation; Leadership management; QR attendance; Visitor invitations & conversion; Announcements & Direct messaging + moderation | 4–5 days | Prisma schema additions (`Chapter`, `Meeting`, `Attendance`, `Message`) approved |
| **Phase 4** | Membership Finance & Payments (41–44, 74–85) | Dues calculation, Razorpay checkout + webhook verification, `Payment` ledger, Invoices, Receipts, Refunds, Failed payment handling, Chapter financial reports | 4–5 days | Razorpay test/live keys & webhook secret configured; `FEATURE_PAYMENTS=true` |
| **Phase 5** | Learning, Support & Admin (38–40, 51, 86–88, 92–96) | Practical Learning Centre (`/learning`, `/admin/learning`, courses/modules/progress); Figma-styled Support Centre (`/support`, `/admin/support`); Audit Centre (U6); System Configuration | 3–4 days | Course content supplied by BECCI |
| **Phase 6** | Business Intelligence & Reporting (45–48, 97–106) | Member Growth Dashboard; Rule-based Referral/Chapter/Financial/Retention analytics & CSV exports; deterministic Smart Alerts (zero AI) | 2–3 days | P1–P4 transactional data present |
| **Phase 7** | Infrastructure & Final Integration (111–113, 117–118 + full validation) | Live Resend email, DLT SMS/WhatsApp, VAPID Web Push, DB backup/recovery, error monitoring, Postgres migration verification, full E2E & security audit | 2–3 days | Third-party credentials (Resend, DLT SMS, VAPID, Postgres) provided |

## Integration Checkpoints
After each phase:
1. `npx tsc --noEmit` & `npx eslint src --quiet` clean.
2. Unit tests (`npm run test:passport`) + phase Playwright E2E at `1440×1024` and `390×844` pass.
3. Update `docs/MBG_FEATURE_TRACKER.md` and handover notes.
4. Request approval before merging into `claude/sleepy-sagan-ns1ovd`.
