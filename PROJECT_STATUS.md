# PROJECT_STATUS
_Last updated: 2026-12-01_

**Stack:** Next.js 15 (App Router) + React 19 + Tailwind v4 + Prisma (SQLite locally, PostgreSQL in production). Server actions + `/api/*` routes.
**Branch:** `claude/sleepy-sagan-ns1ovd`

| Module | State |
|---|---|
| Figma design system import (tokens, fonts, 57 icons, logo, 25 components) | ✅ Done |
| M01 Registration (A1, A2 ×3 steps, A2-R) incl. Aadhaar + community document upload | ✅ Done, tested |
| M02 OTP auth (A3 states, A3-D, A0 sign in, A5 recovery request, dev OTP 1234) | ✅ Done, tested |
| M03 Profession selection (B1 multi-role + primary) + B2 aspirations | ✅ Done, tested |
| M04 Profession-specific onboarding (C–F + Retired/Other) | ✅ Done, tested |
| Member shell (Sidebar, mobile tab bar, More sheet) + T1 dashboard (returning / new registrant) | ✅ Done, tested |
| T2 completion, T3 notifications, T4 settings (+ mobile change, devices, export, delete request), R0 verification | ✅ Done, tested |
| M11 Passport back-end (types, `Passport` table, privacy filter, QR, share/revoke, JSON API) | ✅ Done, tested (10 unit + HTTP e2e). PDF rendering pending (needs the package's print page) |
| M06 Business builder G0–G6 (list, create, identity, category, constitution, registrations encrypted, description) + Passport enterprise/presence | ✅ Done, tested |
| M07 Catalogue H1–H4 (products drawer, services, groups/order, price visibility) + Passport catalogue/services | ✅ Done, tested |
| L1/L2 Gallery + I1 Documents (owner-only files until scanning exists) | ✅ Done, tested |
| P1–P3 Privacy centre + N1 Digital presence + O1–O4 Networking preferences + M1 Credentials + Passport presence/networking/credentials | ✅ Done, tested |
| J1 Operating hours + K1/K2 Locations & service area (`/businesses/[id]/{hours,locations}`) + Passport hours/locations | ✅ Done, tested |
| BECCI Opportunity Engine Phase 2 (`/opportunities`, `/opportunities/[id]`, `/admin/opportunities/**`) | ✅ Done, tested |
| Startup, Innovation & Manufacturing Hub Phase 3 (`/innovation-hub`, `/innovation-hub/startups/[id]`) | ✅ Done (modular foundation), tested |
| Marketplace & B2B Commerce Phase 2 (`/marketplace`, `/marketplace/item/[id]`, `/admin/marketplace`) | ✅ Done, tested |
| Business Networking & Community Phase 2 (`/networking` — discover, connections, communities, discussions, collaborations, referrals) | ✅ Done, tested |
| Admin: edit member details end to end (`/admin/members/[id]/edit`, permission `members.edit`, reason + audit + member notice) | ✅ Done, tested (branch `claude/admin-member-edit`) |
| Admin: delete a member account permanently (`/admin/members/[id]/delete`, permission `members.delete`, Super admin only; typed mobile + reason; DB backup first; audited) | ✅ Done, tested (branch `claude/admin-member-edit-live`) |
| Slack to-dos 2026-12-12 (profile cleanup, homemaker-only, no scheme duplication, certificate business details, non-GST simple bill) | ✅ Done, tsc clean; bill PDF render checked |
| Admin System configuration: eye on/off for member features, onboarding steps and profile questions (`/admin/configuration`, `config`) | ✅ Done, e2e passed (support denied, hide → menu/search/page/onboarding/questions, audit, reset) |
| Mobile Experience & PWA Phase 4 (`manifest.ts`, `sw.js`, `/offline`, mobile nav + quick actions, push preferences, mobile `UploadTile`, `ShareButton`) | ✅ Done, tested |
| External module: Digital Passport presentation | Brief issued (`docs/modules/PASSPORT_BRIEF.md`) — awaiting package |
| M05–M15 (profile, business, catalogue, presence, privacy, enquiries, Passport, QR, PDF, settings) | ⏳ Todo |
| Admin A01–A10 (Figma U0–U7) | ⏳ Todo. A legacy `/admin` (pre-Figma styling) exists and works |
| Integrations (IDSpay, Resend, Razorpay, SMS, Opportunity Engine, IndiaSales) | Adapters partly exist (`src/lib/idspay.ts`, `sms.ts`, `email.ts`). Integration Centre Todo |

**Legacy code:** `/join`, `/login`, `/verify` and `/app/*` are the pre-Figma member flow. They still work and share the same DB and auth. They will be retired as each Figma module replaces them; do not extend them.

## Quotations (Dec 2026)
- `/quotes`: list (tabs All/Drafts/Sent/Accepted/Declined/Expired/Invoiced, open value, won this FY), `/quotes/new`, `/quotes/[id]`, `/quotes/[id]/edit`, `/quotes/[id]/pdf`.
- Same editor as invoices (`kind="quote"`); own QT/yy-yy/NNNN series; "QUOTATION" sheet and PDF with Valid until, no bank details, pay QR or pay link.
- Share PDF (phone share sheet, download fallback), WhatsApp message, email (template `invoiceToCustomer` doc "quote"), print.
- Mark accepted / declined / undo; Make invoice creates a draft invoice (fromQuoteId) and links it back (convertedId).
- Quotations tab in invoicing, nav item, Create menu entry, on/off key `/quotes` in System configuration. e2e passed (22 checks).
