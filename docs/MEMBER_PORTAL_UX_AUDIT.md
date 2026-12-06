# Member Portal — UX Audit

Branch: `claude/member-portal-ux`. Before screenshots: `docs/member-portal-ux/before/` (1440 and 390 px, captured before any change on this branch). After screenshots: `docs/member-portal-ux/after/` (1920, 1440, 1280, 768, 390, 360 px). Capture tool: `scripts/ux-capture.cjs`.

## 1. Routes reviewed

28 member routes (list in `docs/MEMBER_PORTAL_INFORMATION_ARCHITECTURE.md` §1), signed in as an ACTIVE member (9876500013), plus the invoices no-access state as a SUBMITTED member (9876500011).

## 2. Problems found

| # | Area | Problem | Severity |
|---|---|---|---|
| P1 | Navigation | Groups were organised by internal module rather than by member task; Growth Tracker sat with transactional tools, Community/Chapters with networking, Privacy with identity. | High |
| P2 | Navigation | No way to find a section by name in a 30-item menu; no global search across records. | High |
| P3 | Navigation | Events had no menu entry (only a tab inside Meetings); the membership card had no menu entry. | Medium |
| P4 | Dashboard | No single view of membership identity, pending work and business activity; quick actions did not match the member's most common tasks. | High |
| P5 | Dashboard | KPI and quick-action grids left orphan tiles at 768 and 390 px. | Low |
| P6 | Invoices | Members without invoicing saw a bare empty state with no reason and no next step. | Medium |
| P7 | Layout | Content capped at 1160 px left large unused areas at 1440–1920 px; pages were left-aligned inside the content area. | Medium |
| P8 | Page headers | Header actions could squeeze long titles at tablet widths. | Low |
| P9 | Biz Connect | Single long list; tools were only reachable through the sidebar. | Low |
| P10 | Create flows | "Post a requirement" / "Give a referral" shortcuts landed on the list, not the form. | Low |

## 3. Changes made (summary)

P1–P3 → regrouped navigation, query-aware active state, section filter, global search (Ctrl/⌘+K), Events and My Membership entries.
P4–P5 → command-centre dashboard on real data, brief's seven quick actions, grid fixes.
P6 → status-aware invoices no-access page.
P7–P8 → 1280 px content width, centred main, wrapping header actions.
P9 → two-column Biz Connect with a tools panel.
P10 → `?new=1` deep links that open the create form.

Full detail: `docs/MEMBER_PORTAL_UI_IMPLEMENTATION_REPORT.md`.

## 4. Desktop and mobile results

See `docs/MEMBER_PORTAL_RESPONSIVE_QA_REPORT.md` for per-width results and `docs/MEMBER_PORTAL_REGRESSION_REPORT.md` for test results.

## 5. Outstanding issues

- Meetings and Events share one page (`/meetings`); switching tabs inside the page does not change the URL, so the sidebar keeps the item you arrived by highlighted until you navigate.
- Search uses SQLite `LIKE` matching (prefix/substring, case-insensitive for ASCII only); no fuzzy matching or ranking beyond recency.
- Requirements results open the Requirements page filtered by title rather than a dedicated detail page (none exists).
- Members without a live public Passport open in the directory, filtered by name, rather than on a profile page.
- Production operations still pending from earlier work: add `CRON_SECRET` in hPanel and set up the cron jobs; verify `NEXT_PUBLIC_SITE_URL`.
