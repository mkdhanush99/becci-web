# Member Portal — Information Architecture

Branch: `claude/member-portal-ux` · Scope: member portal (member.becci.in) only. The public website, admin portal, APIs, auth, permissions and database records were not changed.

## 1. Routes reviewed

`/dashboard`, `/profile`, `/profile/card`, `/profile/completion`, `/biz-connect`, `/networking`, `/connections`, `/referrals`, `/requirements`, `/partnerships`, `/opportunities`, `/opportunities/[id]`, `/marketplace`, `/marketplace/item/[id]`, `/businesses`, `/invoices`, `/meetings`, `/meetings?tab=calendar`, `/visitors`, `/presence`, `/passport`, `/growth-tracker`, `/chapters`, `/community`, `/innovation-hub`, `/messages`, `/enquiries`, `/notifications`, `/verification`, `/settings`, `/settings/privacy`, `/support`.

## 2. Sidebar groups (desktop ≥1024px, and the mobile "More" sheet)

| Group | Items → route |
|---|---|
| **Workspace** | Dashboard → `/dashboard` · My Profile → `/profile` · My Membership → `/profile/card` |
| **Inbox** | Messages → `/messages` · Enquiries → `/enquiries` · Notifications → `/notifications` |
| **Grow your business** | Biz Connect → `/biz-connect` · Networking → `/networking` · Connections → `/connections` · Referrals → `/referrals` · Requirements → `/requirements` · Partnerships → `/partnerships` · Opportunities → `/opportunities` · Marketplace → `/marketplace` · Businesses → `/businesses` |
| **Manage your business** | Invoices → `/invoices` · Meetings → `/meetings` · Visitors → `/visitors` · Events → `/meetings?tab=calendar` |
| **Your BECCI identity** | Digital presence → `/presence` · Digital Business Passport → `/passport` · Growth Tracker → `/growth-tracker` |
| **Community** | Chapters → `/chapters` · Community → `/community` · Innovation hub → `/innovation-hub` |
| **Account** | Verification → `/verification` · Privacy → `/settings/privacy` · Support → `/support` · Settings → `/settings` |

Inbox and Account are kept in addition to the five groups in the brief so that every existing module stays reachable from navigation ("do not remove existing modules"). Each module appears exactly once.

## 3. Navigation behaviour

- **Expand / collapse:** each group header is a button with `aria-expanded`. The group holding the current page cannot be collapsed.
- **Active state:** the most specific match wins (`/settings/privacy` lights Privacy, not Settings; `/profile/card` lights My Membership, not My Profile). Query-qualified items are matched on their query: `/meetings?tab=calendar` lights **Events**, `/meetings` lights **Meetings**. Active items have an accent background, a gold left rule and `aria-current="page"`.
- **Searchable navigation:** a "Find a section" box above the groups filters items by label or group name; Esc clears it. Shown in the desktop sidebar and the mobile More sheet.
- **Remembered preference:** sidebar rail mode and collapsed groups are stored per browser in `localStorage["becci.nav"]` (`{ rail, closed[] }`). No member data, tokens or OTPs are stored.
- **Mobile drawer:** below 1024px the bottom tab bar (Home, Biz Connect, Passport, Enquiries, More) opens the grouped More sheet with the same filter and Sign out.
- **Top bar (desktop):** rail toggle, current group, global search, Create menu.
- **Mobile header:** logo + current page, Search, Quick actions, Messages (with unread badge), Notifications.

## 4. Global search

Opened by the top-bar search field, the mobile Search button, or Ctrl/⌘+K. Backed by `GET /api/search?q=` (`src/app/api/search/route.ts`, `src/lib/search.ts`).

| Category | Records searched | Visibility rule (same as the page the result opens) | Opens |
|---|---|---|---|
| Members | name | role `member`, status ACTIVE / APPROVED / SUBMITTED / UNDER_VERIFICATION / RECOMMENDED, not self — the `/community` directory rule | Live public Passport `/p/[slug]`, otherwise `/community?q=name` |
| Businesses | name | own non-archived businesses, plus other members' primary, non-archived businesses whose owner is in the directory | `/businesses/[id]` (own) or the owner's Passport / directory |
| Your referrals | prospect, details | only referrals the member gave or received | `/referrals` or `/referrals?tab=given` |
| Requirements | title, category | BUY/RFQ listings that are approved, or the member's own | `/requirements?q=…` |
| Opportunities | scheme name/ministry, opportunity title | published schemes and published BECCI opportunity posts; drafts and illustrative samples are excluded | `/opportunities/[id]` |
| Your invoices | number, buyer, customer | the member's own invoices, and only when invoicing is open to them (`canInvoice`) | `/invoices/[id]` |
| Events | title, location | not cancelled | `/meetings?tab=calendar` |

Results never contain mobile numbers, email addresses, addresses or registration identifiers. Signed-out requests receive 401. Queries shorter than 2 characters return nothing; queries are capped at 60 characters; at most 5 results per category.

## 5. Dashboard structure

1. Welcome and membership identity (status, category, Passport state, membership number or "Issued on approval", validity, business) with profile-readiness ring.
2. Business overview: Connections, Referrals received, Referrals given, Opportunities, Meetings & events ahead, Business won (verified only), Open requirements, Unpaid invoices (only when invoicing is open).
3. Quick actions: Create Invoice, Send Referral, Find Businesses, Create Requirement, Explore Opportunities, Book Meeting, View Digital Passport.
4. Needs your attention (pending actions), Biz Connect Exchange, Upcoming schedule, Digital Passport card, Recent activity.

All values are database counts for the signed-in member; nothing is estimated or sample data.

## 6. Deep links added

- `/requirements?new=1` and `/referrals?new=1` open the create form, then remove the parameter.
- `/community?q=…` and `/requirements?q=…` pre-fill the page's own search.
