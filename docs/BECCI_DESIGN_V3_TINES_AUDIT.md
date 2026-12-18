# BECCI design language v3 — Tines reference audit and approval samples

Status: **approval stage.** The new language is live only on three screens: Dashboard, Biz Connect and the Digital Business Passport hub. Every other screen is unchanged until these three are approved.

## 1. What Mobbin actually holds for Tines

The reference `mobbin.com/sites/tines-…` is a **website** entry. The Mobbin MCP returned **website sections only**, about 40 distinct Tines sections across four searches.

- **Not available:** no Tines product-app screens (storyboard editor, cases, tables, settings). An app-screen search for "Tines" returned other products only: Productboard, Plane, incident.io, Gumloop and others. Tines' in-product tables, drawers, modals, empty states and loading states are therefore **not inspectable on Mobbin**.
- **What was inspected:** Tines' own product UI as it appears inside the marketing sections. That covers the storyboard canvas, action palette, cases card, the "AI Activity Overview" dashboard, the team switcher and the workbench chat.

**Sections studied**

| Group | Sections |
|---|---|
| Heroes | "workflow builder", "intelligent workflow platform", "You told everyone to use AI", "Explore Tines 3B", Enterprise |
| Feature and story | "The power of simplicity" (split panel and storyboard), "Better workflows through AI" (three tinted cards), "Keep important workflows moving" (coloured team tabs and dashboard), "The Tines platform" (divided grid and link column), "Powerful workflows, proven success" (four violet tiles) |
| Content and evidence | Testimonials in tinted cards, latest articles, newsroom |
| Calls to action and footers | "Built by you" CTA panels, light and violet footers |

## 2. Design language extracted (structure, not assets)

| Tines pattern | What it does | BECCI v3 translation |
|---|---|---|
| Mono overline labels ("SEVEN ACTIONS AND A STORYBOARD", "WHY TINES?") | Quiet section naming above large type | `.v3-over`: mono, 11px, 0.12em tracking, secondary text |
| Two-tone display headline (bold line, lighter continuation) | One strong statement plus context | `.v3-display` plus `.v3-soft` (Midnight, then Sapphire at regular weight) |
| Category colour as meaning: each team, phase or action type has a hue; tint surface, darker hairline, matching ink | Colour encodes *what kind of thing*; page ground stays neutral | 8 hues (sapphire, emerald, gold, coral, violet, teal, rose, slate), each as `bg`, `bd`, `ink` and `dot`; ink is AA on its tint |
| Storyboard action node: hued icon square, tiny type label, title | Actions read as steps you can start | `.v3-node` (quick actions, shortcuts, share channels) |
| "Platform" grid: one frame, cells split by 1px rules, not separate cards | Dense, calm grouping without card soup | `.v3-grid` (activity overview, exchange, Passport settings) |
| Dashboard stat with a coloured leading rule (AI Activity Overview) | Number stays neutral; the rule names the category | `.v3-stat` |
| Coloured team tabs strip (IT / Security / Finance / People / Operations) | Wayfinding across sibling tools | `.v3-strip` (Biz Connect tools, each with its live count) |
| Small tag on a block's edge ("Build-time AI", "High") | Phase or status at a glance | `.v3-tag` and `.v3-chip` |
| Tinted split panel with dotted ground (storyboard section) | One hero surface per screen | `.v3-tint.v3-dots` (Passport hero), else white |
| Buttons: solid dark, outline; hover darkens, press scales | Clear primary/secondary | `.v3-btn-solid` (Deep Royal), `.v3-btn-line`, `.v3-btn-gold` (one per screen) |
| Cards lift 2–3px with a soft shadow on hover | Tactile feedback without heavy shadows | Node and strip hover lift; reduced-motion respected |

**Deliberately not copied:** Tines' violet brand, logo, illustrations (flowers, satellites, robots), serif display face and any artwork.

## 3. Existing BECCI implementation reviewed

- **Tokens** (`src/app/globals.css`, Figma "04 — BECCI Design System"): the cream foundation (`bg-page #F7F5EF`, `bg-muted #EFEBE1`, `bg-subtle #FBFAF6`) is the source of the pale-yellow look.
  - v3 remaps these to white, `#F8FAFC` and `#F1F4F8` **only inside its scope**.
  - It also sets secondary text to `#667085` and borders to `#E3E8EF`.
- **Shell** (`src/design/shell.tsx`): grouped sidebar, top bar, mobile tab bar and More sheet are kept. The v3 scope only restyles group labels (mono) and the active item.
- **Components reused:** `Icon` (Figma Lucide set), `StatusPill`, `KpiNumber`, `ReadinessRing` (gained a `light` mode), `MiniPassport` and `ShareButton`. The journey panels and every dialog (share, QR, who can see, regenerate) are unchanged.
- **Public website:** there is no separate public-site folder in this workspace. The public pages are routes in this repo (`/about`, `/membership`, …), which redirect to becci.in on member hosts. **Not touched.**
- **Admin portal:** not touched.
- **Figma and Mobbin assets:** `docs/figma/*` frame inventory and `src/design/figma-assets/icons` were reviewed. The Figma icon set is still the only icon source.

## 4. The three samples (real data, existing functionality)

| Screen | Structure |
|---|---|
| **Dashboard** `/dashboard` | Two-tone greeting with the real count of pending items. Status chips, next step (solid) and Passport (outline). Identity panel: light completion ring plus a divided fact grid. Activity overview as one divided grid with hued rules (8 real counts). "Needs your attention" rows with hued icons. "Start something" nodes. Biz Connect exchange grid. Upcoming with hued date blocks. Passport as the one brand-dark surface. Activity as a timeline. |
| **Biz Connect** `/biz-connect` | Two-tone header with the reply count. Primary actions. **Tool strip**: six hued blocks, each with its own live count: referrals, requirements, partnerships, meetings, visitors and verified wins. Queue panel with hot counts. Shortcuts as nodes. Gold note linking Growth Tracker and Connections. |
| **Digital Business Passport** `/passport` | Tinted sapphire hero with dotted ground: state title, real counts as chips, Share / Preview / QR, and the live document preview beside it. Membership banner and completion journey. Share channels as nodes. **Passport settings** as a two-column divided grid with hued icons and outline actions. |

**Counts added:** Biz Connect's requirements, partnerships and verified-wins counts are new read-only queries using the same filters as the dashboard.

**Preserved:** routes, APIs, schema, auth and permissions. Every link, dialog and server action is unchanged.

## 5. Verification

- **Widths:** full-page screenshots at 1920, 1440, 1280, 1024, 390, 375 and 360 in `docs/screenshots/v3-samples/`. No horizontal overflow and no page errors on any of them.
- **Regression:** `e2e-dashboard`, `e2e-hub`, `e2e-passport`, `e2e-passport-ui`, `e2e-apply` and `e2e-meetings-visitors` all pass.
- **Type and lint:** `tsc` clean; eslint clean on the changed files; production build passes.

## 6. Rollout plan after approval

1. Lift the `.bdp-member:has([data-ds3])` token remap to `.bdp-member` (whole portal) and retire the cream tokens.
2. Move `v3-*` classes out of the `[data-ds3]` scope.
3. Apply the patterns page by page:
   - **Divided grids** for lists of settings or stats.
   - **Nodes** for create actions.
   - **Hued tags** for categories and statuses.
   - **Strips** for sibling-tool hubs: Networking, Meetings and Events, Settings.
   - **Split tinted hero**: only where a page has one primary object (Membership card, Verification, Digital presence).
4. Registration and onboarding take the white ground, type and buttons. Their selection cards stay.

## 7. uxpeak+ critique applied (revision 2)

Sources: uxpeak+ "Make Any UI Look Premium", "Make the hierarchy visible", "What should people notice first?" and "Empty States as First Impressions".

- **Colour:** the interface is neutral navy. Gold marks only the one highlight or something waiting on the member; emerald marks done/live. The rainbow per-KPI, per-node and per-tool hues are removed.
- **Hierarchy:**
  - The Dashboard leads with what needs the member; the name is in a small greeting line.
  - Two lead metrics (business won, referrals received) sit above quieter secondary stats; on phones the secondary stats are behind "Show all activity".
  - One filled button per screen. The Passport page picks the membership CTA, then "Continue", then Share.
- **Structure:**
  - One container per screen ("Needs your attention" / "Waiting on you"); the other groups use spacing and hairlines.
  - Surfaces are flat, with no hover shadows.
  - No count appears twice: the requirements KPI moved to the exchange only, and the queue keeps only what waits on the member.
- **Empty states:** no "0" badges; "None waiting" plus one action. Zero KPIs show a next step. Upcoming and Activity have calm empty lines with one action.
- **Mobile:**
  - Attention comes before the stats.
  - Biz Connect tools are compact rows.
  - The Passport hero has two buttons; QR moved to settings.
- **Consistency:**
  - The journey card is restyled as a divided grid, without dashed tiles.
  - The odd last fact or cell spans the row.
  - Passport settings are chevron rows; only Copy and Change stay buttons.
- **Visual:** the Dashboard shows the real mini Passport (only when the member already has one) instead of describing it.

Verified at 1920, 1440, 1280, 1024, 390, 375 and 360 with no overflow and no page errors. The dashboard, hub, passport, passport-ui, apply and meetings-visitors e2e tests pass.

## 8. Application shell and placement system (approval stage)

References: Tines app screens on Mobbin (Reporting with the sidebar, the account menu, the ⌘K search overlay), notification popovers (Contra, Productboard) and tabbed account pages (Dropbox Dash, Klaviyo, Givingli). uxpeak+ "Make components feel designed" (nav: groups, icons, soft accent for the current item; tabs: icon, clear indicator, real panels).

**Sidebar = primary navigation only.** Logo, "Find a section", grouped collapsible sections, collapse control at the bottom.
- Workspace: Dashboard.
- Inbox: Messages, Enquiries, Notifications.
- Grow your business: Biz Connect, Networking, Connections, Referrals, Requirements, Partnerships.
- Manage your business: Invoices, Meetings, Visitors, Events.
- BECCI identity: Digital Passport, Digital presence, Growth Tracker.
- Account: Profile, Membership, Verification, Settings, Support.
- Explore (collapsed by default): Businesses, Opportunities, Marketplace, Chapters, Community, Innovation hub, so every existing route stays reachable.
- The identity card and Sign out moved out of the sidebar into the account menu. Privacy is reached from Settings and from Account & privacy.

**Header = global controls, same on every page.**
- Left: breadcrumb (group › page).
- Then global search (Ctrl K).
- Right: Create (existing quick-create flows), the notification bell with its unread count, help, and the avatar menu.
- The bell opens a popover anchored to it: the latest 8 notifications, "Mark all as read", "View all notifications" and "Alert settings". It is served by the new `GET/POST /api/notifications`, which reads only the member's own rows.
- The avatar menu holds: the name and status, My profile, Membership, Account settings, Help and support, Sign out.
- Phones: a compact header with search, create, bell and avatar. On phones the popovers span the screen under the header. The bottom tab bar is unchanged; "More" shows a dot when there are unread messages.

**Page structure** (`src/design/page-head.tsx`): breadcrumb (phones only, since the header shows it on desktop), title, short description, page tabs (links with their own URLs), main sections. `Section` puts each action next to the heading it controls.

**My Profile & Membership:** one route with three tabs.
- **Membership** (`/profile`): identity, membership facts, registration details with the registration documents, payment history and a membership card preview that links to `/profile/card`.
- **Profile** (`?tab=profile`): personal information with the photo and per-row Change links, profession (Edit profile), business details (Manage business), digital presence (Share Passport when live) and profile completion.
- **Account & privacy** (`?tab=account`): the same rows as `/settings`, now including Privacy controls.
- `/settings`, `/profile/card` and `/profile/completion` are unchanged routes.

**Colour:** the white token remap now applies to the whole member portal (`.bdp-member`), so the cream page grounds are gone everywhere in the portal.
