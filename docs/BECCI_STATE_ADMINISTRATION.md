# BECCI — State and district administration

## Roles

Two new admin roles join the existing six. Both need the mobile OTP and the authenticator (MFA), like every admin.

| Role | Jurisdiction | Can | Cannot |
|---|---|---|---|
| State administrator (`state_admin`) | One or more states | See members and applications; reveal sensitive fields (with a reason, audited); suspend and restore; review applications, documents and community verification; record payments; export | Anything outside its states. Moderation, master data, admin users, communications, monitoring, KYB verification, programmes and analytics outside the state dashboard |
| District administrator (`district_admin`) | One or more State/District pairs | The same as a state administrator **except suspend/restore** | The same as a state administrator |

Every other role (Super admin, Membership officer, Moderator, Data steward, Support, Auditor) stays national. The permission matrix on Admin users shows both new columns, and it is the matrix the server enforces.

## Assigning a jurisdiction

`Admin → Admin users`, Super admin only.
1. Invite the person, or change an admin's role to State administrator or District administrator.
2. Fill in the jurisdiction field on that row:
   - State administrator: states separated by commas, for example `Telangana, Andhra Pradesh`.
   - District administrator: `State/District` pairs, for example `Telangana/Hyderabad, Telangana/Warangal`.
3. Names are checked against the registration lists (`INDIAN_STATES`, `DISTRICTS`). Matching ignores case. A misspelt name is refused.
4. The change applies from the next request, because the jurisdiction is read from the database each time. It is audited as `adminuser:scope_changed`, with the old and new values.

## Where a member "is"

- `Member.state` and `Member.district` copy `data.reg.state` and `data.reg.district` (the communication address).
- The database client (`src/lib/db.ts`) refreshes both on every create, update or upsert that writes `data`, so no code path can leave them stale.
- `scripts/backfill-member-location.mjs` runs on every build (from `prepare-db.mjs`). It is idempotent and only writes rows that differ. Locally it filled 41 existing rows; a second run changed 0.
- No member data is changed or removed.
- A member with no state recorded is visible only to national roles.

## Enforcement: server side, fail closed

1. **`requireAdmin(cap, mode, { scoped: true })`** (`src/lib/auth.ts`). A state or district administrator is refused by every `requireAdmin` call that does not pass `{ scoped: true }`. A caller passes it only after it filters or checks every record by `a.scope`. Any page, action or route not reviewed for jurisdiction is therefore closed to them by default.
2. **Console layout** (`src/app/admin/(console)/layout.tsx`). Scoped administrators may open only these areas:
   - `/admin` (dashboard)
   - `/admin/members`
   - `/admin/applications`
   - `/admin/m/*` (application review)
   - `/admin/community-verify`
   - `/admin/audit` (own entries)
   - `/admin/states` (the state dashboard)

   Any other `/admin` path redirects to `/admin?denied=1`. If the path header is ever missing, nothing is shown.
3. **Lists, exports and counts** filter in the database with `memberWhere(scope)` (`src/lib/jurisdiction.ts`). This covers:
   - the dashboard
   - the member list and member CSV
   - applications and the applications CSV
   - the community verification queue
   - the document queue count
4. **Records** use `assertMemberInScope`, which answers 404, so the record's existence is not disclosed. This covers:
   - the member record
   - application review
   - the community verification detail
5. **Actions** use `scopeError` and return "Member not found." This covers:
   - reveal, notes, duplicate flags, suspend/restore
   - record payment, renew, correct term, void payment, activate
   - application status and document status
   - legacy community check
   - community verification decision
6. **Files**:
   - the community certificate route checks scope and returns 404
   - the membership certificate and receipt (`membershipViewer`) check scope
   - the KYB document route and the IndiaSales link are national-only
7. Every refusal is audited as `jurisdiction:denied` with the target and the attempted action.

An empty or unreadable assignment matches no member (`{ id: { in: [] } }`), so it never falls back to national access.

## Tests

- `npm run test:jurisdiction` (unit, 6 tests) covers:
  - national roles are unrestricted
  - state and district matching
  - empty or corrupt assignments fail closed
  - the capability matrix for the new roles
  - input parsing and validation
- `scripts/e2e-jurisdiction.cjs` (desktop 1440 and mobile 390) uses three members (TG/Hyderabad, TG/Warangal, AP/Guntur). It checks:
  - **State admin (Telangana):**
    - sees TG members only, in the list, the member CSV and the applications CSV
    - an AP record, an AP application, an AP community request and an AP community certificate all return 404
    - the TG membership certificate returns 200; the AP certificate returns 404
    - schemes, KYB verification, admin users, analytics, requests and communities are all denied
    - a tampered note action (memberId swapped to the AP member) is refused, writes nothing and is audited
  - **District admin (Telangana/Hyderabad):**
    - sees Hyderabad only; the Warangal record returns 404
  - **Unassigned state admin:**
    - sees nobody
  - **Super admin:**
    - a bad district name is refused
    - a valid assignment is saved and audited

## Limits

- Programme areas (schemes, opportunities, marketplace, meetings, chapters, referrals and so on) are not jurisdiction-aware yet, so they stay closed to scoped administrators. They can be opened one at a time by adding scope filters and `{ scoped: true }`.
- The jurisdiction follows the member's communication address. Correspondence and permanent addresses do not change it.
- The six national roles keep the matrix marked "proposed — awaiting BECCI Q15". The two new roles follow the same proposal and need BECCI's approval of the exact capabilities.

## State comparison dashboard (`/admin/states`)

Open to Super admin, Membership officer, State administrators and District administrators. It is always limited to the viewer's jurisdiction.

- **Filters:**
  - From and To dates, as Indian calendar days. The default is the last 365 days.
  - State, then District once a state is chosen.
  - Membership category.
  - Primary role.
- **Figures** are live counts from member records, with no estimates or sample data. The headline figures are:
  - registrations
  - applications submitted
  - active members
  - pending review
  - women (self-declared)
- **Charts:** the charts are the shared ones in `src/design/charts.tsx` (one hue for bars; validated colours for lines; each chart has hover and keyboard tooltips and a data table):
  - registrations by state or district (top 12)
  - registrations per month, as a line chart of the top three plus Other
  - membership status mix
  - primary role mix
- **Comparison table:** one row per state, or per district within the chosen state, plus a total. Columns:
  - registrations
  - submitted
  - active
  - pending
  - rejected
  - women
  - MSME declared
  - business profiles
  - community certificates verified (count only)
  - share of registrations

  Clicking a state shows its districts.
- **Downloads (CSV, audited `states:export`):**
  - the state table
  - the district table
  - registrations per month

  Each file has a header that records the period, filters and generation time. The CSV export uses the same jurisdiction filter as the page.
- **Empty state:** "No registrations match", with guidance to widen the filters.
- **Never shown:** community or caste breakdowns, disability, contact data, or anything about an individual member.

Tests: `scripts/e2e-states.cjs` (desktop and mobile).
- The figures equal database counts: total, Telangana, Andhra Pradesh, active and Hyderabad.
- Drill-down works, and the filters keep the chosen state.
- The district and monthly CSV downloads have the right content and are audited.
- The role filter narrows the results.
- The empty state appears.
- A state administrator asking for another state still sees only Telangana, on screen and in the CSV.
- No page-level horizontal scroll at 390 px.
