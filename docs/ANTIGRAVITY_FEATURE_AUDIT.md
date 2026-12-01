# Antigravity feature audit

Audited by Claude Code on 2026-12-01 by reading the code of every branch and running its tests on the integrated branch `integration/antigravity`. A feature counts as verified only if its own test passes **on the integrated code**.

**Statuses:**
- Complete and verified
- Implemented but needs testing
- Partially implemented
- UI only / backend missing
- Duplicate functionality
- Blocked by dependency
- Not implemented

## Branches (all 12 pushed and accessible; each is one commit on `1204126`)

| Branch | Commit | Date (UTC) | Files | Schema changes | Test |
|---|---|---|---|---|---|
| `antigravity/phase0-mbg-audit` | `347f8fb` | 10:45 | 5 (docs only) | none | – |
| `antigravity/hours-locations` | `8420ff2` | 09:33 | 17 | none (`Business.data` JSON) | `e2e-hours-locations.cjs` |
| `antigravity/networking-community` | `f038ad2` | 09:39 | 8 | none | `e2e-networking.cjs` → renamed `e2e-community.cjs` |
| `antigravity/opportunity-engine` | `cd63858` | 09:43 | 15 | none (uses `Scheme`, `Post`, `Community`) | `e2e-opportunities.cjs` |
| `antigravity/innovation-hub` | `b13508a` | 09:45 | 9 | none | `e2e-innovation-hub.cjs` |
| `antigravity/marketplace` | `4422908` | 09:53 | 12 | none (uses `Business`, `CatalogueItem`, `Listing`, `ListingReply`, `Post`) | `e2e-marketplace.cjs` |
| `antigravity/mobile-pwa` | `8aa0a18` | 10:06 | 19 | none | `e2e-mobile-pwa.cjs` |
| `antigravity/biz-connect-signature` | `e6fc1c8` | 10:53 | 11 | none (uses `Referral`) | `e2e-signature.cjs` |
| `antigravity/biz-connect-meetings` | `a93e022` | 11:01 | 14 | none (uses `Event`, `Invitation`, `Post`) | `e2e-meetings-visitors.cjs` |
| `antigravity/biz-connect-ops` | `e16140d` | 11:22 | 10 | none (uses `ContactRequest`, `RecoveryRequest`, `DataRequest`) | `e2e-ops.cjs` |
| `antigravity/biz-connect-hub` | `79e2ff0` | 11:26 | 9 | none (uses `Ticket`, `TicketMessage`, `Referral`, `Event`) | `e2e-hub.cjs` |
| `antigravity/biz-connect-partnerships` | `000cf24` | 11:49 | 12 | none (uses `Listing`, `Post`). **Upstream commit says WIP** | `e2e-partnerships.cjs` |

No branch changed `prisma/schema.prisma`. All features reuse existing models, so no migration is needed. Several features store records as `Post` rows with a `kind` (for example `PARTNER_REQ`) and a JSON body; see Risks in `BECCI_MASTER_STATUS.md`.

## Feature inventory

The test results are in §"Test evidence" below.

| Module | Feature | Member side | Admin side | Status | Backend / data | Auth | Notes / missing |
|---|---|---|---|---|---|---|---|
| Business builder | Operating hours (J1) | `/businesses/[id]/hours` | – | Complete and verified | `Business.data.hours`; Passport `hours` | owner-checked actions | – |
| Business builder | Locations and service area (K1/K2) | `/businesses/[id]/locations` | – | Complete and verified | `Business.data.locations/serviceArea`; home address reduced to district/state | owner-checked | 4 unit tests added |
| Networking & community | Member discovery | `/community` (Discover tab) | – | Complete and verified | `src/lib/networking.ts` privacy-safe projection | requireMember | Moved from `/networking` (conflict) |
| Networking & community | Connections (request / accept / decline) | `/community?tab=connections`, `/connections` | – | Complete and verified | `ContactRequest` | requireMember, rate-limited, audited | Two entry points (`/community` tab and `/connections`). **Duplicate functionality**, same data |
| Networking & community | Community groups and discussions | `/community` | – | Complete and verified | `Post` | requireMember | 8 fixed groups, no moderation queue |
| Networking & community | Collaboration posts and replies | `/community?tab=collaborate` | – | Complete and verified | `Listing`, `ListingReply` | requireMember | Overlaps with marketplace/partnerships (same `Listing` table) |
| Biz Connect | Private notes on connections | `/connections` | – | Complete and verified | member-only | requireMember | – |
| Growth tracker | Referrals, 7-stage lifecycle, closure value, reminders | `/referrals` | `/admin/referrals` (monitor, verify closure) | Complete and verified | `Referral`, `src/lib/referrals.ts` | requireMember / requireAdmin | Referrals can also be created in `/community` (collaborate) and legacy `/app/networking`. **Duplicate UI, same model**; consolidate later |
| Growth tracker | Leaderboard, member and chapter performance | `/growth-tracker` | `/admin/reports` | Implemented but needs testing | aggregates `Referral` | requireMember / requireAdmin | Only the route loads were tested; numbers not cross-checked |
| Biz Connect | Hub | `/biz-connect` | – | Complete and verified | aggregates | requireMember | – |
| Biz Connect | 1:1 meetings, chapter calendar, RSVP, QR attendance | `/meetings`, `/meetings/checkin` | `/admin/meetings` | Complete and verified | `Event`, `Invitation`, `Post` | requireMember / requireAdmin | QR check-in uses a link; no camera scanning |
| Biz Connect | Visitor management | `/visitors` | `/admin/visitors` | Complete and verified | `Invitation` | requireMember / requireAdmin | – |
| Biz Connect | Support centre | `/support` | existing `/admin/support` | Complete and verified | `Ticket`, `TicketMessage` | requireMember / requireAdmin | Legacy `/app/support` also exists on the same data. **Duplicate UI** |
| Biz Connect | Admin requests queue (recovery, data requests) | – | `/admin/requests` | Complete and verified | `RecoveryRequest`, `DataRequest` | requireAdmin + audit | This was handoff task 2 |
| Biz Connect | Profile / dues summary | `/profile` | – | Implemented but needs testing | `Member` | requireMember | No payments, so the dues figure is informational only. "My profile" nav still says Soon |
| Biz Connect | Business requirements and partnerships exchange | `/requirements`, `/partnerships` | `/admin/partnerships` | Partially implemented | `Listing`, `Post` (`PARTNER_REQ`) | requireMember / requireAdmin | Upstream marked WIP. Its test passes after an overflow fix at 390 px |
| Opportunity engine | Discovery, filters, eligibility badges, bookmarks, activity | `/opportunities`, `/opportunities/[id]` | `/admin/opportunities` (create, edit, publish) | Complete and verified | real `Scheme` catalogue plus admin-managed `Post` entries | requireMember / requireAdmin | Applications are recorded as activity; no external submission |
| Innovation hub | Startup showcases | `/innovation-hub`, `/innovation-hub/startups/[id]` | – | Complete and verified | real `Business` records | requireMember | – |
| Innovation hub | Programmes, mentors, investors | `/innovation-hub` | – | UI only / backend missing | **Hard-coded sample data, labelled "[Sample]"** (`src/lib/innovation-hub.ts`) | requireMember | Applications and mentorship requests are audited and notify, but target sample entries; needs real admin-managed data |
| Marketplace | Product and service discovery, supplier directory | `/marketplace` | – | Complete and verified | `Business`, `CatalogueItem` (respects item visibility) | requireMember | No images (catalogue photos are owner-only); no public media exposure |
| Marketplace | Enquiries, RFQ, seller quotation, quote comparison, buyer accept | `/marketplace`, `/marketplace/item/[id]` | `/admin/marketplace` (reports, featured, monitoring) | Complete and verified | `Listing`, `ListingReply`, `Post` | requireMember / requireAdmin | – |
| Marketplace | Listing reports and moderation | `/marketplace/item/[id]` | `/admin/marketplace` | Complete and verified | `Post` | requireAdmin on actions | – |
| Passport | vCard download | `/api/passport/[slug]/vcard` | – | Complete and verified | built only from the filtered `PassportView` | Passport audience rules | No private phone or email in the vCard |
| Passport | Section configurator | `/settings/privacy/sections` | – | Implemented but needs testing | `savePassportConfig`, `setPassportStatus/Audience` | requireMember | Moved from `/settings/privacy` (conflict with Figma P1). Interim until the Passport S1 package |
| Passport | Public profile page, publication, printable PDF/certificate | – | – | **Not implemented** | the back-end exists (`/api/passport/*`, QR) | – | Passport UI (S0–S6) is still with the external package; no `/p/[slug]` page and no PDF |
| Mobile / PWA | Manifest, static-only service worker, offline page | all | – | Complete and verified | `public/sw.js` never caches pages or APIs | – | – |
| Mobile / PWA | Quick actions, mobile admin drawer, notification filters, push preferences, share button, upload progress | various | admin drawer | Complete and verified | push preferences stored; **no push sender** | – | Push delivery itself is not implemented (no provider) |
| Docs | 120-feature MBG audit, roadmap, tracker, DB architecture, testing strategy | `docs/MBG_*.md` | – | Reference | – | – | Written before the integration; some statuses are now outdated (this file supersedes them) |

## Test evidence (integrated branch, dev server, Chromium)

All tests were run on `integration/antigravity` after the merges:
- `npx tsc --noEmit` passes.
- `npx eslint src --quiet` passes.
- `npm run test:passport` passes 26/26 (my 22 plus Antigravity's 4 hours and locations tests).
- `npx next build`: pass.
- End-to-end: **19/19 pass**. `signature` and `passport` passed on the second attempt (first-compile timeout).

End-to-end results come from the final full run (each test was retried once to rule out first-compile timeouts; the attempt count is recorded in the integration report). Antigravity's own e2e scripts were **not** taken on trust. They were re-run here, and four needed fixes caused by the integration itself (§"Defects found" in the integration report).
