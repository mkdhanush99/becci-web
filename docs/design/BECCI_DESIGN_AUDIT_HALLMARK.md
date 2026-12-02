# MBG Member and Admin Web Applications: design audit (Hallmark method)

**Date:** 2 Dec 2026.
**Build audited:** branch `claude/sleepy-sagan-ns1ovd` at `ae577b3`, as a local production build with test data only.
**Screens captured:** 36 screens:
- member portal at 1440 px (18 screens);
- member portal at 390 px (3 screens);
- admin console at 1440 px (15 screens).

Selected screenshots are in `docs/design/audit/`.
**Scope:** an audit only. No code, routes, tokens or behaviour were changed. A redesign starts only on the screens you approve (see §7).

---

## 1. Method: Hallmark, adapted to an application

[Hallmark](https://github.com/nutlope/hallmark) (MIT) is an agent design skill whose purpose is that a build should "refuse to look AI-generated". I read its README, `SKILL.md` and the references `gates.md`, `craft.md` and `data-viz.md`. I could not reach its `redesign.md`, the audit procedure, or the `sloplint.mjs` thresholds. Where this audit relies on Hallmark, it uses the gates and craft rules from the files I read.

Hallmark's useful core for an application:

| Hallmark idea | Applied here as |
|---|---|
| **Grades.** FAIL (Floor: a correctness, access or honesty breach) / REFLEX (a default a language model falls into; fix it or waive it with a reason) / WARN / NOTE | Each finding carries one of these grades plus a priority (P0–P3) |
| **Gate 3 "card tells"** (equal tiles with an icon above the heading), **gate 4** (card inside a card), **gate 9** (every section separated the same way) | Repetitive card structures |
| **Gate 69 "the echo"** (one fact repeated) and **gate 68 "wireframe page"** (empty slots) | Weak information density and repeated metrics |
| **Gate 54** (the eyebrow) and **gate 67** (tracked-caps label), both Floor in Hallmark | Over-labelling and decorative overlines |
| **Gate 75** (text under 12 px), **gate 37** (more than 3 font families), **gate 40** (contrast) | Typography |
| **Surface ladder.** Whitespace, then hairline, then tinted well, then card; at most one shadow | Excess containers and rounded boxes |
| **data-viz.md.** Choose the form first; more than about 7 categories goes in a table; bars from zero; one accent series | Data visualisation |
| **The fake send (gate 70)** and **invented metrics (gate 46a)** | Honesty of states and numbers |

Hallmark is written mainly for marketing pages. Some of its gates do not apply to a dense operations tool and are **not** used against MBG:
- the 120 px section gap;
- the 80-words-per-viewport budget;
- the hero rules;
- the middle-dot rule (gate 63).

Middle-dot meta lines such as "Hyderabad · Telangana" are an established, approved convention in the BECCI Figma. They are kept, but capped at 3 items.

---

## 2. Brand and direction: two conflicts that need your decision first

### 2a. The stated MBG palette is not the palette the applications use

| Role | Palette in this brief | What ships today (from the approved Figma file `y1VDrC77dlWtHoWtphn4qO`, page 04, in `src/app/globals.css`) |
|---|---|---|
| Navy | `#06385F` | `bg-inverse #081A30`, `action-primary #10365C`, `text-accent #174A78` |
| Accent | Orange `#F4770B` | Signature gold `#C6A15B` (Figma rule: gold is "only the signature line and Passport ornaments, never buttons, links or chrome") |
| Page | Warm Ivory `#F7F6F2` | `bg-page #F7F5EF` (almost identical) |
| Text | Graphite `#252B32` | `text-primary #121826` |
| White | `#FFFFFF` | `bg-surface #FFFFFF` |

None of `#06385F`, `#F4770B`, `#F7F6F2` or `#252B32` appears anywhere in the repository. The brief also asks me not to overwrite established design-system rules. Both cannot hold, so I have not changed any token.

If the MBG palette is adopted, these contrast checks apply:
- **Orange `#F4770B` on white is 2.8:1.** That fails WCAG for text and for Hallmark gate 40, so orange can only be a non-text accent (rules, markers, chart highlight, focus ring) and never button text or link colour.
- **Navy `#06385F` on white is 12.1:1**, which is fine for text and primary buttons.
- **Graphite `#252B32` on ivory is about 13.2:1**, which is fine.

**Decision needed (Q-D1):**
- (A) keep the Figma-approved BECCI tokens as they are; or
- (B) remap the existing tokens to the MBG palette, keeping the token names and changing only their values, with orange limited to non-text accents.

Option B changes every screen at once, including the Passport and emails, and needs a sign-off that the Figma file is superseded.

### 2b. "Zoho CRM-inspired" direction

Nothing in the repository or its docs mentions Zoho. I read it as the standard enterprise-CRM pattern:
- a persistent left module navigation;
- **list views**: a filter bar, a dense sortable table, saved views and bulk actions;
- **record pages**: a header with the key fields and actions, tabs, and related lists;
- compact KPI rows rather than hero banners.

The new admin console screens (U1–U7: Members, Member record, Audit, Communications, Users) already follow this pattern. The member portal does not.

---

## 3. What is already good (keep)

- **Design-system adoption on the member side.** All 22 member route groups import `@/design/*`. None uses the legacy `.card/.btn/.pill` classes, and there are no gradients anywhere (0 matches).
- **Admin U-series list and record pattern.** Members (screenshot 15), Audit and Communications are close to the CRM direction already: filter bar, dense table, status pills with dot and text, masked sensitive fields with an audited reveal.
- **Honest states.** "Counts are live from the system. No illustrative numbers." Empty queues say so. "Self-declared" badges are used. This passes Hallmark gates 46a and 70.
- **Typography system.** One UI family (Onest) plus one display serif (Source Serif 4), in Figma text styles. This is within Hallmark gate 37.
- **Accessibility.** There is a focus ring on every control, a reduced-motion fallback, and 44 px or larger touch targets.

---

## 4. Findings

### P0: defects (Hallmark Floor-level). Fix regardless of redesign approval

| # | Finding | Evidence | Grade |
|---|---|---|---|
| F1 | **Two sets of chrome on 13 member routes.** The public becci.in header (marketing nav and "My Account") and the public footer render above and below the member shell. On a phone, the BECCI logo appears twice, plus a full site footer. Cause: `src/components/PublicChrome.tsx` hides public chrome only for a fixed list of paths. It is missing `community`, `marketplace`, `opportunities`, `referrals`, `meetings`, `requirements`, `partnerships`, `innovation-hub`, `growth-tracker`, `biz-connect`, `visitors`, `connections` and `support`. | 02, 03, 04–09 | FAIL |
| F2 | **Raw stored JSON shown to members.** A Requirements card shows `{"text":"500ml amber glass jars…","meta":{"type":"RFQ",…` as its description. | 09 | FAIL (honesty and legibility) |
| F3 | **Audit log has no paging.** The page renders as one 24,000 px column. Admin Marketplace "Featured & visibility" lists rows with no paging either. | 14, 13 | FAIL (Hallmark gate 58 budget; a usability defect) |

### P1: structure and density

| # | Finding | Evidence | Hallmark gate | Grade |
|---|---|---|---|---|
| F4 | **The Biz Connect hub is the AI card grid:** six equal cards, each with a heading, two lines and an "Open …" button, duplicating the sidebar. | 04 | 3 card tells, 8 template | REFLEX |
| F5 | **The same metrics repeat on four screens.** "Referrals given/received", "Closed business ₹82,000" and "1:1 meetings" appear on Biz Connect, Growth Tracker, Referrals and Admin Reports. They are formatted differently each time ("1 / 0", "1 Given" with "0 Received", "Total referrals 1"). | 04, 05, 06, 12 | 69 echo | REFLEX |
| F6 | **The KPI tiles are boxed equal cards with combined numbers.** "1 / 0" and "1 / 1" hide what each number means. Tiles have no comparison and no link to the underlying list. | 04, 05, 06, 10, 12 | 3, data-viz "stat row" | REFLEX |
| F7 | **Opportunities is a card wall.** 56 items in two-column cards make an 8,850 px page, and every card repeats "View details · Official link · Save". With more than 7 items of the same shape, this should be a dense list or table with saved views and sorting by deadline. | 08 | data-viz "> ~7 → table", 9 | REFLEX |
| F8 | **Marketplace shows the same items twice:** "Featured listings" and then "All listings" with identical cards directly below. | 07 | 69 echo | REFLEX |
| F9 | **The member navigation has 24 items in one sidebar.** On the phone it is a five-tab bar plus "More". Several pairs overlap: Networking and Community and Connections; Referrals and Growth Tracker and Biz Connect; Requirements and Partnerships and Marketplace RFQs. There is no "module" grouping as in a CRM. | 01–09 | 42 default chrome | REFLEX |
| F10 | **The admin legacy operations pages use a second visual language.** These are Applications, `/admin/m/[id]`, Marketplace, Schemes, Support, Reports, Referrals, Meetings, Visitors and Requests. They use legacy classes: `.card` with `rounded-2xl`, `.th` uppercase 11 px headers, `text-[11px]`, and a navy "Secretariat operations console" hero with a gold tag and monospace IDs. This adds 0 to 22 off-token styles per page next to the U-series screens. | 11, 12, 13 | 37/75, surface ladder | REFLEX |
| F11 | **Admin dashboard "Distribution by profession".** Nine bar rows, seven of them 0, take half the panel. "Needs attention" is the actionable part, but it is secondary. | 10 | data-viz (bars only for 2–5 values; drop zero series) | WARN |

### P2: typography, labels and containers

| # | Finding | Evidence | Gate | Grade |
|---|---|---|---|---|
| F12 | **Decorative and internal eyebrows on every page.** "BECCI Biz Connect", "BECCI Core Module", "Phase 3 Foundation · Innovation & Manufacturing", "BECCI Member Portal". These are internal programme names, not navigation. The sidebar already says where you are. | 04, 05, 09, 16 | 54 eyebrow | REFLEX (Floor in Hallmark) |
| F13 | **25 uses of `text-[11px]`** plus uppercase tracked table headers (`.th`, `.kicker`, Reports tiles). This is below Hallmark's 12 px minimum and mixes tracked and untracked label styles. | 11, 12, 13 | 75, 67 | REFLEX |
| F14 | **"Optional" on every filter label.** Filters are optional by nature, so the label adds noise to every list header. | 02, 07, 08 | 68 wireframe | WARN |
| F15 | **Rounded containers everywhere.** There are 72 `rounded-full` and 37 `rounded-xl`/`2xl` outside the token radii, and pill-shaped filters (Admin Members, Audit) next to square selects on the same bar. Every list item is a bordered rounded card, even inside a bordered panel (Support threads). | 15, 14, Support | 4 card in card, surface ladder | REFLEX |
| F16 | **Inconsistent filter-bar controls.** Admin Members uses pill buttons for "State: any". Admin Schemes uses a native select plus a "Filter" button. Applications uses a select plus "Filter" plus quick-queue chips. Member lists use a labelled select with no Apply button. There is no single list-view filter pattern. | 11, 15, Schemes | interaction consistency | REFLEX |
| F17 | **Primary actions sit in different places.** "+ Give a referral", "+ Post requirement" and "+ Submit B2B RFQ" are at the top right. Meetings' "Mark completed" and "Cancel" are inside the card. Marketplace has a "Save" button on every card. Admin uses "Export (audited)" as a secondary button at the top right. | 06, 07, 09 | 19 stock second action | WARN |
| F18 | **Shadows.** 42 shadow utilities, including legacy `.shadow-pop`, against a design system that allows elevation only for overlays and the Passport document. | code | surface ladder | WARN |

### P3: polish

- **F19:** Notifications has good density and grouping (Today / This week). Keep it as the reference for member list views.
- **F20:** Empty states are honest but large (a 160 px panel for "No referrals received yet"). They could be inline rows in the list.
- **F21:** Numbers are not set with `tabular-nums` in tables and KPI rows, so ₹ values do not align (Hallmark craft.md).
- **F22:** The admin "Waiting 17 h" and "Last verified 1/12/2026" use three date formats across the console ("2 Dec, 05:02", "1/12/2026", "17 h").

---

## 5. Prioritised improvements

| Priority | Improvement | Screens | Effort | Risk |
|---|---|---|---|---|
| **P0-a** | Add the 13 missing member routes to the shell list in `PublicChrome` (one regex, no route change). | All member module pages | XS | None |
| **P0-b** | Render the parsed requirement text, not the stored JSON. | Requirements | XS | None |
| **P0-c** | Paginate Audit log and Admin Marketplace (25 per page, as Members already does). | Audit, Admin Marketplace | S | None |
| **P1-a** | **CRM list-view pattern for members**, built from existing components (`Field`, `Tabs`, `ListRow`, `StatusPill`): one filter bar, a dense row list or table, saved tabs, a right-aligned primary action. Apply it to Opportunities first (largest gain), then Marketplace (drop the duplicate "Featured" block; feature with a badge and sort order instead), Requirements and Partnerships. | 07, 08, 09, Partnerships | M | Low; data and actions unchanged |
| **P1-b** | **One KPI row component.** One number per tile, a plain label, tabular numerals, the tile links to its list, no border boxes (hairline dividers instead). Show each metric in one place: Growth Tracker owns performance; Biz Connect shows only "what needs me now". | Biz Connect, Growth Tracker, Referrals, Admin dashboard, Admin Reports | M | Low |
| **P1-c** | **Biz Connect hub → work queue.** Replace the six-card grid with a list of pending items (requests to answer, meetings this week, referrals to update), each linking to its module. | Biz Connect | S | Low |
| **P1-d** | **Admin legacy pages → U-series look.** Move Applications, Support, Schemes, Reports and Marketplace onto the same table, filter-bar and header pattern as Members and Audit. Restyle only; queries, actions and routes are unchanged. | 11, 12, 13, Support, Schemes | L | Medium (largest pages) |
| **P1-e** | **Navigation IA.** Group the 24 member items into about 6 CRM-style modules (Home · Profile & businesses · Passport · Network: directory, community, connections · Business: referrals, meetings, requirements, partnerships, marketplace · Opportunities · Inbox · Account). Routes are unchanged; this is sidebar grouping only. Needs BECCI sign-off: this is open risk 7 in `BECCI_MASTER_STATUS.md`. | Shell | S | Needs sign-off |
| **P2-a** | Remove internal eyebrows ("Phase 3 Foundation", "BECCI Core Module") and the "Optional" filter tags. Raise `text-[11px]` to `t-caption` (12 px), with sentence-case table headers. | Many | S | None |
| **P2-b** | One filter-bar pattern in the admin console (labelled selects plus Apply, chips only for quick queues), and one date format (`2 Dec 2026, 05:02` for records, relative time only for "waiting"). | Admin lists | S | Low |
| **P2-c** | Surface ladder: list items become rows with hairline dividers inside a single panel, not cards inside a panel. Keep the radius at the tokens (4/8/12), with pills only for status. | Support, Meetings, Opportunities | S | Low |
| **P3** | `tabular-nums` on numeric columns and KPI rows; inline empty states. | All tables | XS | None |

All of these reuse existing components: `@/design/ui`, `@/design/interactive`, `@/design/admin-shell`. Where a pattern does not exist yet (the KPI row and list-view filter bar), it is added **once** to `src/design/ui.tsx` and replaces the ad-hoc versions; no duplicate components. No backend, API, route or data change is needed for any item except P0-c, which adds a paging parameter on two admin pages.

---

## 6. Screens in this audit

| File | Screen |
|---|---|
| `audit/01-member-dashboard.jpg` | Member home (T1) |
| `audit/02-member-community-double-chrome.jpg` | Community at 1440, showing F1 |
| `audit/03-member-community-390.jpg` | Community at 390, showing F1 (two logos plus the site footer) |
| `audit/04-member-biz-connect.jpg` | Biz Connect hub (F4–F6) |
| `audit/05-member-growth-tracker.jpg` | Growth Tracker (F5, F6) |
| `audit/06-member-referrals.jpg` | Referrals (F5, F6, F20) |
| `audit/07-member-marketplace.jpg` | Marketplace (F8, F14) |
| `audit/08-member-opportunities.jpg` | Opportunities, first 2,200 px of 8,850 (F7) |
| `audit/09-member-requirements.jpg` | Requirements (F2) |
| `audit/10-admin-dashboard.jpg` | Admin U1 (F11) |
| `audit/11-admin-applications-legacy.jpg` | Legacy Applications console (F10, F13, F16) |
| `audit/12-admin-reports.jpg` | Admin Reports (F5, F13) |
| `audit/13-admin-marketplace.jpg` | Admin Marketplace (F3, F10) |
| `audit/14-admin-audit-log.jpg` | Audit log, first 1,400 px of 24,226 (F3) |
| `audit/15-admin-members.jpg` | Admin Members (U2): the reference list view |
| `audit/16-member-notifications.jpg` | Notifications: the reference member list |

---

## 7. Approval needed before any redesign

1. **Q-D1 palette:** (A) keep the current BECCI Figma tokens, or (B) remap the tokens to the MBG palette (orange as a non-text accent only).
2. **P0 fixes (F1–F3):** these are defects, not redesign. Approve them to go ahead.
3. **Screens approved for redesign:** pick from P1-a to P1-e and P2-a to P2-c. Recommended first batch: **P1-a Opportunities and Marketplace**, **P1-b KPI row + P1-c Biz Connect**, and **P1-d Admin Applications and Support**.
4. **P1-e navigation regrouping:** needs BECCI sign-off.

---

## 8. Decisions and implementation (2 Dec 2026)

**Decisions:**
- **Q-D1 palette:** keep the Figma BECCI tokens. No token changed.
- **P0 fixes:** approved.
- **Redesign:** P1-a, P1-b/c, P1-d and P2-a/b/c approved.
- **P1-e navigation:** not approved; still needs BECCI sign-off.

Every change below is a restyle only. No route, server action, query semantics or permission rule changed, except the additions noted.

### Shared pieces (added once, reused)

| Piece | File | Replaces |
|---|---|---|
| `KpiRow`: one number per tile, hairline dividers, tabular numerals, the tile links to its list | `src/design/ui.tsx` | Ad-hoc boxed tiles on Referrals, Growth Tracker, Biz Connect, admin Dashboard, Reports, Marketplace and Applications |
| `filter` flag on `TextField`/`SelectField`/`FieldShell` (no "Optional" tag) | `src/design/ui.tsx` | "Optional" on 14 list filters |
| `FilterBar`, `FilterSelect`, `FilterSearch`, `QueueTabs`, `Table`, `TR`/`TD`, `Pager` (the Figma U2 Members pattern) | `src/design/admin-list.tsx` | The inline filter pills in Members and Audit, and the legacy `.field/.btn/.th/.card` controls in Schemes, Support, Applications, Marketplace and Reports |
| `day()`, `when()`, `ago()`: one date style in IST | `src/lib/format.ts` | 23 different `toLocaleString` calls in the admin console, plus the Support and Meetings dates |

### P0 (defects)

| # | Fix | File |
|---|---|---|
| F1 | The 13 member routes were added to the shell list; public header and footer no longer render inside the member portal | `src/components/PublicChrome.tsx` |
| F2 | Marketplace RFQs on Requirements show the member's text, not the stored JSON | `src/app/(member)/requirements/page.tsx` |
| F3 | Audit log is paged on the server (50 per page, `?page=`; `auditRows` gained `skip`). Admin Marketplace catalogue is paged (25 per page) | `audit/page.tsx`, `src/lib/audit-view.ts`, `marketplace/page.tsx` |
| (found while restyling) | Support and Connections passed the `inputClass` *function* as a class name, so reply inputs had no field styling | `SupportClient.tsx`, `ConnectionsClient.tsx` |

### Redesigned screens

| Screen | Before | After |
|---|---|---|
| Opportunities | 56 two-column cards, 8,850 px tall | One list panel with dense rows, category and match in the meta line, deadline and Save on the right, a sort control (best match, deadline, name), and a result count |
| Marketplace | A "Featured" block repeating the same items above "All listings", plus category chips duplicating the Category select | One list, featured items first with a badge, a result count; supplier rows in the same pattern |
| Biz Connect | Six equal module cards plus four boxed metrics that repeated Growth Tracker | A work queue: referrals to acknowledge, meeting requests to answer, confirmed meetings, open referrals, events, visitors. The title says how many items need a reply. Metrics live only in Growth Tracker |
| Growth Tracker, Referrals | Boxed tiles with combined numbers ("1 / 0") | `KpiRow`, one number per tile; the leaderboard uses the shared table |
| Admin Dashboard (U1) | Five boxed tiles; distribution chart with 7 zero rows; "Needs attention" secondary | `KpiRow` with links; "Needs attention" first; distribution shows only non-zero roles, with the empty roles named in one line |
| Admin Applications | Navy "Secretariat operations console" hero with a gold tag, monospace caps, legacy shadows, `text-[11px]` tracked labels | `AdminHeader`, `KpiRow`, the U2 filter bar with queue tabs, the shared table with status pills, a "Next in review" panel, "Recent activity" with readable action names |
| Admin Support, Schemes, Reports, Marketplace | Legacy `.card`/`.th`/`.field`, mixed pills, three date formats | The U-series header, filter bar, table, status pills and `KpiRow` |
| Member Support, Meetings | Stacked cards (a card inside the page for each ticket or meeting) | Rows inside one panel; readable status ("Confirmed", not "CONFIRMED") |
| Eyebrows | "BECCI Biz Connect", "BECCI Core Module", "Phase 3 Foundation · Innovation & Manufacturing", "BECCI Member Portal" on 11 pages | Removed; the sidebar already shows the location |

### Not changed (deliberately)

- Legacy `/app/*` and the registration `Wizard`: they still hold 21 `text-[11px]` labels, but they are outside the approved screens.
- Member Dashboard, Passport, Businesses and Settings already follow the approved Figma frames.
- Navigation grouping (P1-e) is waiting on BECCI.

## 9. Taste Skill pass on the public Passport page (2 Dec 2026)

**Scope (user decision):** the public Passport page `/p/[slug]` only, with the BECCI tokens kept. The skill is installed locally and git-ignored. It is Taste Skill 2.5.1, read in full; its scripts were checked for network and process calls before running.

**Fixed after the skill's checkers flagged them:**
- The h1 is now larger than the h2s on phones.
- A skip link was added.
- A share image (`opengraph-image`) was added. It shows the name only for a live public Passport.
- Footer links are 44 px tap targets.
- The Passport link under the QR code is no longer truncated.
- "Share link" button wording.
- Nav hover state.
- Side padding is kept from 1024 to 1279 px; content used to touch the screen edge there.
- At 390, the share actions have their own titled block.
- The enterprise facts use two columns until 1280 px.
- Products with no public photograph render as a price list instead of empty picture frames.
- Old public-site fonts are no longer preloaded. Font files went from 7 (273 KB) to 4 (161 KB), and `perf.mjs` reports 0 FAIL.

**Not applied:** the skill's marketing-layout rules: hero ends at the fold, one section per screen, `.wrap` and split-line geometry, a visual in every section, the h1 names a product category, a dealt scroll moment, and no caption under a visual (the link under the QR code is functional). The page follows the approved Figma S2 frames. The skill's gate allows at most 5 waivers, so it was not armed. `check.mjs` needs the kit's own section markup and could not run on this page. `text-contrast` asks for 7:1 (WCAG AAA); the body text is 6.9:1 and 5.2:1, which passes WCAG AA, and the approved tokens are kept.
