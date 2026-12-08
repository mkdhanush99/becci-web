# Scheme engagement, application tracking and admin analytics

This extends the existing Opportunities / Government Schemes module. Existing scheme data, eligibility matching (`lib/match.ts`), routes and saved-opportunity behaviour are unchanged.

## What is tracked

| Event | Where it is recorded | How double counting is prevented |
|---|---|---|
| `view` (impression) | Card at least 50% on screen for 1 s in the list (`useImpression`) | One per member and scheme per 30 minutes (server key) |
| `detail` | Detail page opened (`useDetailEvent`) | One per member and scheme per 30 minutes |
| `revisit` | Derived on the server: a detail open on a later IST day than the first one | One per member, scheme and day |
| `eligibility` | "Check my eligibility" on the detail page | Client event id + 3-second server window |
| `bookmark` / `unbookmark` | Server side, inside `toggleSavedOpportunity` | 3-second server window |
| `share` | Share button (native share or copy link) | Client event id + 3-second window |
| `apply_click` | Click on Apply / Official website | Client event id + 3-second window |
| `redirect` | `/opportunities/go/scheme:<id>`: the server records it, then 303-redirects to the official link | Same event id as the click, 3-second window |
| `submitted` | Member presses "I submitted my application" (source `member`) | One per application |
| `outcome` | Member reports approved / not approved (source `member`) | One per change |

Each event stores scheme, member, type, timestamp, event id, source (list, detail, saved, share, direct…) and device category (mobile, tablet, desktop, other). **No IP address and no user agent are stored.**

## The funnel

Viewed → Engaged → Eligibility checked → Apply clicked → Redirected → Application submitted → Approved / Rejected.

- An Apply click is not an application, and a redirect does not show the external form was completed.
- An application reaches **Application submitted** only through an explicit member confirmation or an admin status change. Nothing is moved there automatically.
- `submittedSource` and `outcomeSource` record who confirmed it (`member` or `admin`).
- No authorised government API callback exists, so none is claimed.
- Behaviour stages only move forward. The update is a conditional write, so a concurrent request can never move an application backwards.

## Database changes (additive; `prisma db push` at build)

- **`SchemeEvent`**
  - Fields: schemeId, memberId, type, eventId, `dedupeKey` (unique), source, device, meta, at.
  - Indexes on (schemeId, at), (memberId, at) and (type, at).
- **`SchemeApplication`**
  - One row per member and scheme: stage, submittedAt/submittedSource, decidedAt/outcomeSource, reference.
  - Unique on (memberId, schemeId).
- **`SchemeApplicationLog`**
  - Every stage change: from, to, by (system/member/admin), actorId, reason, at.

Existing models are untouched. Admin status changes are also written to `AuditLog` (`scheme_application.stage`). Analytics exports are audited too (`analytics.scheme_export`).

## Security and privacy

- `POST /api/scheme-events`
  - Requires a signed-in member and accepts JSON only, up to 16 KB and 50 events.
  - Only `view`, `detail`, `eligibility`, `share` and `apply_click` are accepted from the browser. `submitted`, `redirect` and outcomes cannot be sent this way.
  - Only published schemes are tracked.
  - Rate limit: 120 stored events per member per minute, then HTTP 429.
  - It returns counts only, never analytics.
- **Admin pages and exports**
  - They require the membership operations capability. Status changes need `operations` act, plus a reason.
  - Moderator, support, data steward and auditor are refused.
- **Retention**
  - The daily `/api/cron/events` job deletes events older than `SCHEME_EVENT_RETENTION_DAYS` (default 400, minimum 30).
- **Aggregation**
  - All aggregation happens on the server. The browser receives totals, rows per scheme and chart series only.

## Admin screens

- **`/admin/analytics/schemes`** (also a "Schemes" tab on Analytics)
  - **Filters:** Today, 7, 30 and 90 days, custom dates (IST), scheme, category, member, chapter and application status.
  - **KPIs:** four headline KPIs with a comparison against the previous period of the same length, then a row of rates.
  - **Charts:**
    - Engagement trend line (engaged members and apply clicks; palette checked for colour-blind separation).
    - Funnel.
    - Top schemes by views and by apply clicks.
    - Category performance.
    - Member engagement distribution.
    - Drop-off between steps.
    - Applications by stage.
  - **Scheme performance table:** sortable, searchable, 20 rows a page, exportable to CSV (UTF-8 BOM, formula-injection safe) or Excel (`.xls` SpreadsheetML).
- **`/admin/schemes/applications`**
  - A board with 8 columns, filterable by member name, scheme, category and chapter.
  - Accurate count per column (the latest 50 cards are shown).
  - "Change status" asks for a reason and is audited.
- **Member record › Scheme activity tab** (operations only)
  - Counts, applications with confirmation source and stage history, and a searchable timeline (latest 300 events).

**Scheme categories** for analytics are derived from each scheme's funding type (`lib/scheme-category.ts`). They are not stored.

**Definitions**
- Engagement rate = engaged members ÷ members who viewed.
- Application conversion = confirmed applications ÷ members who viewed.
- Funnel steps count each member once per scheme.
- Confirmed steps count confirmations made in the period.

## Member side

- **Detail page**
  - "Check my eligibility" shows the result of the existing match rules.
  - Apply goes through the tracked redirect, and there is a Share button.
  - After opening the portal: "Did you submit an application?" with an optional reference. Once submitted, the member can report the outcome.
- **List**
  - Activity now reads "Opened official portal", not "Opened application". Old "applied" records display the same way.

## Profile photo

- On **Profile › Member identity**: Add, Change and Remove.
- **The cropper:**
  - A circular mask over a 288 px stage.
  - Drag (mouse or touch), pinch, scroll wheel or slider to zoom (1–4×).
  - Rotate 90°, reset, keyboard arrows and +/−.
  - A thirds grid while dragging, and a low-resolution warning.
  - Escape or Cancel discards it.
- **Upload:**
  - The browser uploads only a 512 × 512 JPEG; the original never leaves the device.
  - The server checks type, size (2 MB) and file signature, keeps one photo per member and audits the change.
- **Visibility:**
  - Served by `/api/avatar/<memberId>` to signed-in members and admins only.
  - Shown in the sidebar at once, without a reload.

## Inner pages

- Member pages share the entry-page look:
  - A pill section tag.
  - A large, light navy title with a gold rule.
  - Pill buttons and softly raised cards.
- These are applied through `PageHeader`, `MemberPage` and `Card`, scoped to the member portal (`.bdp-member`).
- The admin console is unchanged.

## Tests

- `scripts/e2e-schemes.cjs` (45 checks) covers:
  - API guards and impression dedupe.
  - Detail and revisit, eligibility, bookmark, share.
  - Double-click on Apply, the server redirect, and that a redirect is not counted as a submission.
  - Member confirmation and the rate limit.
  - KPI, funnel, table and filter accuracy against the database.
  - CSV and Excel exports, board counts, a refused move without a reason, and approval with history and audit.
  - The member Scheme activity tab, permissions for 3 roles, and mobile width.
- `scripts/e2e-photo.cjs` covers:
  - Crop and save (512×512 JPEG), live sidebar update, members-only access.
  - Replace keeps one file; fake JPEG and oversize files are rejected; cancel does not upload.
  - Non-image files refused, mobile cropper, remove.
