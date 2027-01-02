# BECCI member and admin portal: design upgrade audit and proposal

Branch: `claude/design-upgrade` (created from `claude/business-growth-features` at `ed8fc6a`).
Scope: member portal (member.becci.in) and admin console (admin.becci.in) only. The public website becci.in and the in-app public routes (`/`, `/about`, `/membership`, `/news` and similar) are not touched.
Status: audit and direction only. No visual change has been made yet.

## 1. Reference document

`Website-Skills-Joanna-Stoffregen.pdf` was not in this session: it is not attached to the conversation and not on disk. This audit works from the nine skills it names, which were each inspected directly (section 2). If the PDF holds guidance beyond those skills, attach it and it will be folded in before Phase 1.

## 2. The nine skills

| # | Skill | Upstream HEAD (checked today) | State in this environment | Use in this project |
|---|---|---|---|---|
| 1 | Frontend Design (anthropics/skills) | `c82f95b` | Installed (plugin `frontend-design`) | Direction and typography choices |
| 2 | Taste (Leonxlnx/taste-skill) | `952435f` | Installed in the repo, `.claude/skills/design-taste-frontend` (v2.5.1) | Limited. It is written for marketing websites (one section per screen, photographs, dealt heroes). Most of its rules do not apply to app screens. Only its anti-template checks and hover/press rules are used |
| 3 | Impeccable (pbakaus/impeccable) | `bc91dce` | Installed twice: repo copy v4.13.1, plugin v4.13.8 | Main critique and polish tool after each phase (Operate mode) |
| 4 | UI UX Pro Max (nextlevelbuilder) | `95b29e8` | Installed (plugin `ui-ux-pro-max`) | Data-table, form and dashboard checklists |
| 5 | GSAP Skills (greensock) | `aed9cfd` | Installed: 8 `gsap-*` skills in `~/.claude/skills` | Reference only. GSAP is **not** a dependency, see section 3 |
| 6 | Emil Kowalski's Skills | `8191efe` | Installed (plugin `emil-kowalski-skills`, 10 skills) | Motion language, Sonner toasts, mobile-native fixes |
| 7 | Three.js Skills (cloudai-x) | `0e18186` | Installed: 13 `threejs-*` skills | Reference for the one existing Three.js moment |
| 8 | ThreeUI (@designcodeio/threeui) | `68802d5`, npm 1.2.0 | Installed: 43 `add-*` skills, source in `~/.claude/threeui-source` | Not used in the portal. No component fits an operational screen; adding one would be decoration |
| 9 | Meng To's Skills (MengTo/Skills) | `05c9baf` | **Was missing.** Installed today at user level: `no-ai-design-slop`, `audit-ai-design-slop`, `design-first-ui-prompting`, `optimize-web-animations`, `audit-reference-originality` | Anti-slop gate during build; animation performance audit in Phase 6 |

The other 280 skills in MengTo/Skills (video editing, X posting, Apple Instruments, image generation) do not apply and were not installed. `performance-profiling` was installed and then removed because it is Apple-platform only. Nothing was added to the repository or to `package.json`.

## 3. Libraries already in the app (reused, nothing added)

| Need | Already installed | Decision |
|---|---|---|
| Motion | `motion` 14 (Framer Motion) | Keep as the one motion library. GSAP would duplicate it; it is not added |
| Toasts | `sonner` 2 | Keep; becomes the single success/error feedback channel |
| Primitives (dialog, popover, dropdown, tabs, tooltip) | `radix-ui` 1.8 | Keep; drawers, menus and modals are built on it |
| Icons | `lucide-react` | Keep; one stroke width (1.75) and two sizes |
| Animated numbers | `@number-flow/react` | Keep for KPI figures only |
| 3D | `three` 0.187 | Keep the existing single use; no new 3D |
| Fonts | `next/font` Onest + Source Serif 4 (already self-hosted) | Keep; no new font download |

## 4. Audit findings (from 70 screenshots at 1440 and 390, member and admin)

### Defects

1. **The three growth features render inside the public website's header and footer.** `/exchange`, `/consortiums` and `/impact` are missing from the route list in `src/components/PublicChrome.tsx`, so members see the becci.in marketing nav ("About Us, Leadership…", "My Account") above the portal and the public footer below it. This is a bug from the growth-features work and is fixed in Phase 1.
2. **Two design systems run side by side.** `globals.css` holds a legacy set (`navy #0A2352`, `bone`, `canvas`, `teal`, Inter/Jakarta/Playfair, `.btn`, `.card`, `.pill`) and the Figma "bdp" set (`#081A30`, `#174A78`, Onest/Source Serif). Pages mix both: teal and old navy still appear in places, and there are three button families (`.btn`, `.btn-ds`, `.v3-btn`).
3. **The ground is not white.** The admin console content sits on `#F7F5EF` cream (`bg-bg-page`), which breaks the owner's "pure white, no cream" rule. Member pages are white but cards use tinted fills inconsistently.
4. **Secondary text is `#4A5568`/`#5E6878`**, not the specified `#667085`.

### Hierarchy and composition

5. **Every list page has the same composition:** title, paragraph, pill tabs, a row of filter boxes, then cards or an empty state. Exchange, Consortiums, Partnerships, Requirements and Referrals look interchangeable. The page title is the only cue to where you are.
6. **Statistic boxes dominate.** The dashboard opens with five "0" boxes, Biz Connect with six, Meetings with three, the admin dashboard with five. For a new member these are a wall of zeros that says nothing.
7. **Filter rows are form fields, not filters.** "Category: any / State: any / Industry: any" boxes plus an Apply button take a full row (two rows on mobile, four stacked boxes before the first result) and give no sense of what is filtered.
8. **Empty states are centred icon + sentence in a large white box** (Enquiries, Meetings, Messages, Support, Referrals). They waste the first screen and rarely show what the page will hold.
9. **Dashboard greeting ("1 thing needs you.") is strong, but the right column is a stack of small unrelated blocks** (completion ring, membership facts, passport promo, upcoming, activity) of equal weight.
10. **Detail pages** (exchange, consortium, outcome) list facts as label/value rows with the same weight as the primary action; the next step a member must take is not the visual lead.

### Information architecture

11. **Member sidebar has 33 links in 7 groups**, including duplicates in meaning: "Opportunities" (Explore) vs "Opportunity Exchange" (Grow); "Events" is a query-string alias of Meetings; "Profile" and "Membership" both open `/profile`; Networking vs Connections vs Community. The Explore group hides Businesses, which is a core object.
12. **The admin sidebar shows 30+ items in a flat "Programmes" list of 17.** Moderation of the three growth features is split between "Moderation", "Opportunity Exchange", "Consortiums" and "Business impact" with no grouping by the job (moderate, verify, report).

### Mobile (390 px)

13. Filters stack into four full-width boxes before content; the Exchange page needs two screens of scrolling to reach the first opportunity.
14. The bottom tab bar overlays content without a bottom inset on several pages (dashboard passport card is cut behind it).
15. Admin tables become card lists, which is right, but the cards repeat every label and show "–" placeholders for missing values.

### Interaction and feedback

16. Page changes have no transition; filter changes reload with no pending state; form submissions show an inline Alert after a redirect but no immediate feedback on the button.
17. Hover states exist on links but cards that are fully clickable have no hover or press response.
18. Loading skeletons exist only on a few routes (`loading.tsx` is missing on most).

## 5. Design direction: "The Chamber Register"

One idea runs through every screen: BECCI is a register of verified businesses, and the portal reads like a well-kept institutional register, not a SaaS template. White paper, ruled lines, a serif for the things that carry authority (page titles, verified figures, names on the Passport), a clean sans for everything you operate, and champagne gold used only where BECCI has verified something.

### Colour (exact owner palette, roles fixed)

| Token | Hex | Role |
|---|---|---|
| `paper` | `#FFFFFF` | The only page ground, member and admin |
| `ink` | `#081A30` Midnight | Headings, primary text, admin sidebar plane |
| `action` | `#10365C` Deep royal | Primary buttons, selected tab, active nav marker |
| `accent` | `#174A78` Sapphire | Links, focus ring, info status, charts (primary series) |
| `rule` | `#D9E2EC` Silver blue | All 1px lines, table rules, input borders |
| `wash` | `#D9E2EC` at 30% on white (= `#F4F6F9`) | Table header, hover row, selected filter chip. No other tint |
| `muted` | `#667085` | Secondary text (4.97:1 on white, passes AA) |
| `seal` | `#C6A15B` Champagne gold | "Verified by BECCI" seal, hallmark rule, verified figures' underline. Never decoration |
| `seal-deep` | `#A9874C` Muted gold | Seal stroke and hallmark on hover. Text in gold uses `#7A5C22` (6.2:1); `#A9874C` itself is 3.4:1 and is never used for text |

Status colours stay as they are (success, warning, error) and always carry an icon and a word.
Removed: teal, legacy navy `#0A2352`, cream `#F7F5EF`, bone, canvas, gradients.

### Typography

- **Source Serif 4** (semibold) for page titles, the dashboard greeting, verified money figures and names on the Passport. Optical sizes make it read as print, which suits a register.
- **Onest** for all UI: navigation, labels, tables, forms, body text. Tabular figures on for every number column.
- Scale (px): 12 / 14 / 16 / 18 / 22 / 28 / 36 / 48. Line height 1.5 for text, 1.15 for serif display.
- Overlines (small caps label above a section) become sentence-case 13px muted labels; the current all-caps letter-spaced overlines are removed except in the Passport document.

### Signature details (the brand lives here, not in effects)

1. **Page header as a register entry:** breadcrumb, serif title, one-line purpose, then a hairline rule that begins with a 32px gold "hallmark" segment. Same on every page; it is the only gold on most screens.
2. **The BECCI seal:** a small gold ring-and-check mark beside anything BECCI verified (referral value, outcome, business registration, Passport). Self-reported values never get it; they get a muted "Self-reported" label. This makes the platform's core promise (verified, not self-declared) visible everywhere.
3. **Ruled lists over boxed cards:** collections (opportunities, consortiums, outcomes, referrals) become ruled rows with a strong left column (title and type) and a right column (status, date, value). Cards are kept only where an item has an image or is a document (Passport, membership card).
4. **Figures set like a ledger:** money and counts right-aligned, tabular, serif for verified totals; zero states replaced by a sentence ("No verified referral value yet. Close a referral to see it here.").

### Layout and grid

- 12-column grid, 24px gutters, content max 1200px; 16px side gutter on phones.
- Spacing scale 4 / 8 / 12 / 16 / 24 / 32 / 48 / 64.
- Radius: 6px controls, 10px panels, full for avatars and the seal only. No 16–24px "bubbly" radii.
- Elevation: none on panels (rules do the work). One overlay shadow for menus, drawers and dialogs.
- Breakpoints: 360, 390, 768, 1024, 1280, 1440.

### Page compositions (replacing the one repeated template)

| Surface | New composition |
|---|---|
| Member dashboard | Left 8 columns: the greeting and the one or two things that need the member, as full-width task rows with the action button on each. Below: "Your verified record": referral value, outcomes, connections set as a ledger strip (one row, not five boxes). Right 4 columns: membership status panel and the Passport preview as a real miniature document. Activity becomes a timeline. |
| Biz Connect | A hub: "Waiting on you" queue first, then the six tools as a compact two-column directory with counts inline, not six stat boxes. |
| Passport | The document is the hero (larger, centred, real proportions); settings move to a right-hand settings list with clear status per row. |
| Exchange, Consortiums, Requirements, Partnerships | Shared list layout with a **filter bar** (search + chips that open popovers, active filters shown as removable chips, result count, instant apply), ruled result rows, and a right-hand detail **drawer** on desktop (full page on mobile). Each feature keeps its own lead: Exchange shows closing date and type; Consortiums show formation progress (participants accepted / roles filled); Impact shows verification state and value. |
| Detail pages | Two columns: left = the record (header, facts, history timeline); right = a sticky "Your next step" panel with the one primary action and the state explained. |
| Impact Ledger | Reads as a ledger: verified total in serif at the top, then a ruled table of outcomes with self-reported and verified columns side by side. |
| Admin dashboard | "Needs attention" queue as the lead (counts as badges on rows), KPIs reduced to one ruled strip, charts below. |
| Admin queues (applications, verification, community verification, exchange, consortiums, impact) | One shared queue layout: filter bar, dense table with sticky header, row opens a review drawer with the decision form; keyboard j/k to move between rows. |
| Admin navigation | Regrouped by job: Overview · Members (Members, Applications, Verification, Community verification, Requests, Fee waiver) · Growth programmes (Exchange, Consortiums, Business impact, Referrals, Partnerships, Opportunities, Marketplace, Networking) · Chapters & events · Reports (State dashboard, Analytics, Reports) · System (Admin users, Audit, Monitoring, Master data, Content, Communications). Locked items stay hidden as today. |
| Member navigation | 5 groups, 22 links: Home · Inbox (Messages, Enquiries, Notifications) · Grow (Biz Connect, Referrals, Requirements, Partnerships, Opportunity Exchange, Consortiums, Connections) · My business (Businesses, Invoices, Meetings & events, Visitors, Marketplace) · My BECCI (Passport, Impact Ledger, Growth Tracker, Profile & membership, Verification). Settings and Support move to the account menu and sidebar footer. Duplicates (Events alias, Profile/Membership pair, Opportunities vs Exchange) are merged; old URLs keep working. |

### Motion language (built on the existing `motion` library)

| Token | Value | Used for |
|---|---|---|
| `instant` | 100ms ease-out | Hover colour, press scale (0.98) |
| `quick` | 160ms ease-out | Dropdowns, popovers, tabs underline, chips |
| `panel` | 240ms cubic-bezier(0.32, 0.72, 0, 1) | Drawers, dialogs, mobile sheets |
| `page` | 200ms ease-out, 6px rise | Route content entrance (content only; shell stays still) |
| `stagger` | 30ms, max 6 items | First paint of list rows |

- Success: the submit button morphs to a check, then a Sonner toast; the new row highlights once with a wash fade.
- Timeline items and progress (consortium formation, membership lifecycle, verification steps) animate their fill once when they enter view.
- `prefers-reduced-motion`: every transform becomes an opacity change or nothing; NumberFlow shows final values.
- No continuous animation anywhere. No 3D in the portal beyond what exists. No GSAP.

### Components to build or rebuild in Phase 1

Page header, filter bar with chip popovers, ruled list row, data table (sticky header, sort, row drawer), drawer, dialog, dropdown/menu, tabs, segmented control, buttons (primary, secondary, quiet, destructive, icon), form field set (label, hint, error, counter), select, checkbox/radio/switch, status badge, BECCI seal, ledger strip, timeline, progress steps, empty state (inline, with the next action), skeletons, toast. All in `src/design/`, replacing the legacy `.btn/.card/.pill` classes progressively without breaking pages that still use them.

## 6. Plan

| Phase | Work | Exit check |
|---|---|---|
| 1 | Tokens, components above, both shells (nav regrouping, PublicChrome fix, white ground), `loading.tsx` skeletons | Unit + e2e suites green; screenshots of shell at 6 widths |
| 2 | Dashboard, Biz Connect, Passport | Screenshots, e2e membership + passport |
| 3 | Exchange, Consortiums, Impact Ledger (list, detail, forms) | e2e exchange, consortium, impact, journey |
| 4 | Remaining member pages | Full member sweep |
| 5 | Admin console | admin, jurisdiction, community-verify, states, fee-waiver suites |
| 6 | Motion and responsive refinement | Reduced-motion and touch runs; animation audit |
| 7 | Accessibility (axe), performance (bundle, LCP), full regression | All suites, 6-width sweep, Impeccable critique |

Business logic, server actions, permissions and data are not changed in any phase. Every phase is committed separately on `claude/design-upgrade`. Nothing is deployed.
