# Member Portal — Responsive QA Report

Branch: `claude/member-portal-ux`. Production build (`npm run build && npm start`) on a local test database.

## 1. Routes reviewed

28 member routes, signed in as an ACTIVE member (9876500013):
`/dashboard`, `/profile`, `/profile/completion`, `/biz-connect`, `/chapters`, `/growth-tracker`, `/requirements`, `/partnerships`, `/businesses`, `/presence`, `/networking`, `/community`, `/opportunities`, `/innovation-hub`, `/marketplace`, `/referrals`, `/invoices`, `/meetings`, `/visitors`, `/connections`, `/passport`, `/messages`, `/enquiries`, `/notifications`, `/support`, `/settings`, `/verification`, `/settings/privacy`.
Also `/invoices` as a SUBMITTED member (9876500011) for the no-access state, and the global search dialog at 1440 and 390 px.

Tool: `node scripts/ux-capture.cjs docs/member-portal-ux/after after 9876500013 1920,1440,1280,768,390,360`. Metrics: `docs/member-portal-ux/after/after-metrics.json` (before: `docs/member-portal-ux/before/before-metrics.json`).

## 2. Results by width

| Width | Routes | HTTP 200 | Horizontal overflow | Notes |
|---|---|---|---|---|
| 1920 | 28 | 28 | none | Content capped at 1280 px (dashboard 1440 px), centred in the content area |
| 1440 | 28 | 28 | none | Sidebar 248 px + top bar with search and Create |
| 1280 | 28 | 28 | none | Biz Connect two columns; dashboard KPI grid 4 columns |
| 768 | 28 | 28 | none | Mobile shell (header + bottom tabs); KPI grid 3 columns with no orphan tile |
| 390 | 28 | 28 | none | Quick actions 2 columns; search full-screen |
| 360 | 28 | 28 | `/messages` → **fixed** | "New message" pushed past the edge; header now wraps (re-captured `messages-360.jpg`, no overflow) |

`after-metrics.json` was written before the `/messages` fix and still records that one overflow; the re-check after the fix reported `overflow false` at 390 and 360 px.

## 3. Problems found and fixed during QA

| Problem | Fix | File |
|---|---|---|
| Messages header overflowed at 360 px | Header row wraps; title block `min-w-0`; actions `shrink-0` | `src/app/(member)/messages/MessagesClient.tsx` |
| Dashboard KPI and quick-action grids left an orphan tile | Last tile spans the remaining columns at each breakpoint | `src/app/(member)/dashboard/page.tsx` |
| Page header actions squeezed titles at tablet width | Actions wrap, capped at 60% width from `md` | `src/design/ui.tsx` |
| Pages left-aligned with empty space at 1440–1920 | Member `<main>` centred; width 1280 | `src/app/globals.css`, 14 pages |

## 4. Desktop results

- Sidebar groups, filter and collapse work; active item correct on every route checked, including `/settings/privacy` (Privacy), `/profile/card` (My Membership), `/meetings?tab=calendar` (Events).
- Search field in the top bar; Ctrl/⌘+K opens the dialog from any page.

## 5. Mobile results

- Bottom tabs (Home, Biz Connect, Passport, Enquiries, More); More sheet shows all groups with the filter and Sign out.
- Header: Search, Quick actions, Messages (unread badge), Notifications — all 44×44 px targets.
- Search opens full-screen with a close button.

## 6. Screenshots

- Before: `docs/member-portal-ux/before/<route>-1440.jpg`, `<route>-390.jpg`
- After: `docs/member-portal-ux/after/<route>-{1920,1440,1280,768,390,360}.jpg`
- Invoices no-access: `docs/member-portal-ux/after/invoices-no-access-{1440,390,360}.jpg`

## 7. Outstanding

- Pages with long lists (Support, Notifications) are tall at 360 px (6–7k px); they are paginated by their existing queries, not changed here.
- Only Chromium was tested; Safari and Firefox were not.
