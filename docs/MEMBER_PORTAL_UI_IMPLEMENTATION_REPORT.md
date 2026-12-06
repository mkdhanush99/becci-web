# Member Portal — UI Implementation Report

Branch: `claude/member-portal-ux`. Covers the "Final UI/UX experience" brief and the "Premium user experience and simplified business workspace" brief. Not merged and not deployed.

## 1. Routes reviewed

All member routes listed in `docs/MEMBER_PORTAL_INFORMATION_ARCHITECTURE.md` §1, at 1920, 1440, 1280, 768, 390 and 360 px (see `docs/MEMBER_PORTAL_RESPONSIVE_QA_REPORT.md`).

## 2. What changed

### Navigation (`src/design/shell.tsx`)
- Regrouped into Workspace, Inbox, Grow your business, Manage your business, Your BECCI identity, Community, Account. Every existing module is still in the menu exactly once. New entries: **My Membership** (`/profile/card`) and **Events** (`/meetings?tab=calendar`) — both existing pages.
- Query-aware active state (`isActive` takes the URL's search params).
- "Find a section" filter in the sidebar and in the mobile More sheet.
- Collapsible groups and rail mode remembered per browser (`localStorage["becci.nav"]`, layout only).
- Desktop top bar gains a global search field (Ctrl/⌘+K); mobile header gains a Search button.

### Global search (new)
- `src/lib/search.ts` — one query per category, each reusing the visibility rule of the destination page; returns title, short subtitle and link only.
- `src/app/api/search/route.ts` — member-only GET, 401 when signed out, `Cache-Control: private, no-store`.
- `src/design/search.tsx` — accessible combobox/listbox dialog: grouped results, arrow-key navigation, Enter to open, Esc to close, loading / empty / error states, full-screen on mobile.

### Dashboard (`src/app/(member)/dashboard/page.tsx`)
- Command-centre layout: welcome + membership identity, readiness ring, business overview, quick actions, needs-your-attention, Biz Connect Exchange, upcoming schedule, Passport card, recent activity.
- Business overview now shows **Connections** (approved, unexpired contact requests) and **Opportunities** (published schemes + published BECCI posts; samples and drafts excluded).
- Quick actions are exactly the brief's seven: Create Invoice (shown as "Invoices" when invoicing is not open), Send Referral, Find Businesses, Create Requirement, Explore Opportunities, Book Meeting, View Digital Passport.
- Grid orphan fixes so the last tile spans the row at every breakpoint.

### Invoices no-access state (`src/app/(member)/invoices/parts.tsx`)
- Replaces the bare empty state with membership status, membership number (when issued), a status-specific next step (Update application / View membership status / Continue application / Ask BECCI), and a list of what invoicing includes. Server-side `canInvoice` checks are unchanged.

### Page layout
- `src/design/ui.tsx` `PageHeader`: actions wrap and stay right-aligned without squeezing the title.
- `src/app/globals.css`: member `<main>` elements are centred in the content area.
- Content width raised from 1160 to 1280 px on 14 member pages (Biz Connect, Connections, Growth Tracker, Innovation hub, Marketplace, Meetings, Opportunities, Partnerships, Profile, Referrals, Requirements, Support, Visitors, Community).
- Biz Connect: two-column layout — "Your queue" plus a "Tools" panel.

### Deep links
- `/requirements?new=1`, `/referrals?new=1` open the create form (used by Create menu and dashboard quick actions).
- `/community?q=`, `/requirements?q=` pre-fill page search (used by global search results).

### Corbel dashboard component
- `src/components/ui/corbel-sales-dashboard.tsx` + `.demo.tsx`, BECCI palette as default; preview at `/ds/corbel` (404 in production, `noindex`).

## 3. Interaction and brand rules applied
- One primary (navy) button per surface: the Create menu in the top bar; page headers keep their existing single primary action. Quick actions and tools are secondary tiles.
- Gold (#C6A15B) is used only for the active-item rule, unread badges and the readiness ring.
- Focus: all new controls use visible focus rings; dialogs trap initial focus and restore it on close.
- Feedback: search shows Searching…, No results, and an error message; nothing fails silently.
- Motion: only the existing 160–180 ms rise on dialogs; no new animation.
- Logo: existing `Logo` component (original BECCI artwork) unchanged.

## 4. Features preserved
APIs, server actions, authentication, OTP rules, permissions (including `canInvoice` and directory visibility), database schema and records, the public website and the admin portal are unchanged. No fake data, sample statistics or non-functional controls were added. See `docs/MEMBER_PORTAL_REGRESSION_REPORT.md` for test evidence.

## 5. Modified files

New:
- `src/lib/search.ts`
- `src/app/api/search/route.ts`
- `src/design/search.tsx`
- `scripts/e2e-search.cjs`
- `scripts/ux-capture.cjs`
- `src/components/ui/corbel-sales-dashboard.tsx`
- `src/components/ui/corbel-sales-dashboard.demo.tsx`
- `src/app/ds/corbel/page.tsx`
- `docs/MEMBER_PORTAL_*.md` (5 files), `docs/member-portal-ux/before/*`, `docs/member-portal-ux/after/*`

Changed:
- `src/design/shell.tsx`, `src/design/ui.tsx`, `src/app/globals.css`
- `src/app/(member)/layout.tsx`
- `src/app/(member)/dashboard/page.tsx`
- `src/app/(member)/invoices/parts.tsx`
- `src/app/(member)/biz-connect/page.tsx`
- `src/app/(member)/community/page.tsx`, `src/app/(member)/community/NetworkingClient.tsx`
- `src/app/(member)/requirements/page.tsx`, `src/app/(member)/requirements/RequirementsClient.tsx`
- `src/app/(member)/referrals/ReferralsClient.tsx`
- `src/app/(member)/connections/ConnectionsClient.tsx`, `src/app/(member)/growth-tracker/page.tsx`, `src/app/(member)/innovation-hub/InnovationHubClient.tsx`, `src/app/(member)/marketplace/MarketplaceClient.tsx`, `src/app/(member)/meetings/MeetingsClient.tsx`, `src/app/(member)/opportunities/OpportunitiesClient.tsx`, `src/app/(member)/partnerships/PartnershipsClient.tsx`, `src/app/(member)/profile/page.tsx`, `src/app/(member)/support/SupportClient.tsx`, `src/app/(member)/visitors/VisitorsClient.tsx` (content width only)
- `src/app/(member)/messages/MessagesClient.tsx` (header wraps at 360 px)
- `scripts/e2e-passport-ui.cjs` (accepts the "Digital Business Passport" label), `scripts/e2e-innovation-hub.cjs` (exact text match)

## 6. Outstanding
See `docs/MEMBER_PORTAL_UX_AUDIT.md` §5.
