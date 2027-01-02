# BECCI mobile app: design system

The design source of truth for the BECCI mobile app. Read this before any mobile UI decision.
Later work refreshes it and records what changed; it is never regenerated from scratch.

## 1. What this app is, and what it is not

- **The website** is the member portal (member.becci.in: `/dashboard`, `/discover`, `/invoices`, every other
  route in `src/app/(member)` and the public pages). It stays exactly as it is. Mobile work never edits its
  pages, components (`src/design/*`), CSS, navigation or routes.
- **The mobile app** is a separate presentation layer that lives under `/m` in the same Next.js project:
  `src/app/m/*` for screens and `src/mobile/*` for its components. It runs as the installed BECCI
  app (PWA) on Android and iOS. Its CSS is one file, `src/mobile/mobile.css`, scoped under `.mx`, so nothing
  leaks into the website.
- **Shared on purpose:** sign-in and session (`requireMember`), the database, business logic and server
  actions in `src/lib/*` and the existing actions files, the BECCI Engine data, the logo files in `/public`.
- **Never shared:** website presentation components (`src/design/*`, `src/components/*`).
- `/app/*` is the older website member portal (its own layout and sidebar). The mobile app does not use it. `/app/marketplace` and `/app/networking` are part of it and are not part of
  it and are left alone.

## 2. App Read and dials (mobile-taste)

APP READ: membership and business companion for Bahujan entrepreneurs in Telangana and Andhra Pradesh, many
of them older and new to business apps. Premium, calm and trustworthy, in the language of fintech and private
membership. Installed web app.
- platforms: Android first-class, iOS first-class, desktop browser best-effort (phone column, max 480px)
- posture: unified brand, with platform-correct behaviour (safe areas, back gesture, system share sheet)

| Dial | Value | Why |
|---|---|---|
| DESIGN_EXPRESSION | 7 | Branded content. A PWA has no native chrome, so the app owns its tab dock and headers, with every safe-area inset, press state and accessible role a native bar would give. |
| MOTION_INTENSITY | 5 | Purposeful motion: card reveal, sheet slide, live totals. Nothing waits on an animation. |
| VISUAL_DENSITY | 4 | Older users and outdoor use: 16px body text, 48px targets, generous spacing. |

**Signature element per screen** (one bold move each, everything else quiet):
- Home: the membership pass, which sits as a wallet card at the top of the screen.
- Biz Connect: the chapter "room", a deep navy stage with the members' faces.
- Tenders: the deadline countdown numerals.
- Invoice: the live paper preview that fills in as you type.

## 3. Colour (official BECCI tokens, unchanged)

| Token | Hex | Use |
|---|---|---|
| `navy` (logo) | #0A2352 | Identity: pass, stage, active tab |
| `action` | #10365C | Primary buttons |
| `inverse` | #081A30 | Deepest surface, pressed primary |
| `inverseRaised` | #10243B | Raised surface on navy |
| `accent` | #174A78 | Links, focus ring, info |
| `accentSoft` | #E6EDF5 | Selected chips, soft fills |
| `gold` | #C6A15B | Membership and verified accents only, never body text |
| `goldDeep` | #A9874C | Gold on light surfaces (borders, numerals) |
| `goldText` | #7A5C22 | Gold-toned text (passes 4.5:1 on page) |
| `page` | #F7F5EF | App background (warm paper) |
| `surface` | #FFFFFF | Sheets, paper, raised groups |
| `muted` | #EFEBE1 | Recessed bands |
| `text` | #121826 / #4A5568 / #5E6878 | Primary / secondary / tertiary |
| `onNavyMuted` | #AAB8C8 | Secondary text on navy |
| `success` | #1F6B4A on #E3F1EA | Only after backend confirmation |
| `warning` | #8A6516 on #F6EEDB | Deadlines within 7 days, things to do |
| `error` | #A23B2A on #F7E4E0 | Errors, deadlines today |

Rules: 60% warm paper, 30% ink and navy, 10% gold and accent. Gold never carries meaning alone. One gradient
family only, navy to inverse (#0A2352 to #081A30), used on the pass and the Biz Connect stage.

## 4. Type

- **Display:** Source Serif 4 (already self-hosted as `--font-serif4`), 600. Used for screen titles,
  the member name on the pass and big numerals (countdowns, invoice total).
- **UI:** Onest (`--font-onest`), 400 / 500 / 600.
- Scale (px / line height): 34/40 display, 28/34 title, 22/28 heading, 17/24 body-strong, 16/24 body,
  14/20 caption, 12/16 overline (600, letter-spacing 0.08em, uppercase). Nothing under 12px. Money and
  numbers use tabular figures.
- Body text never below 16px. Inputs are 16px or larger (no iOS zoom).

## 5. Space, shape and depth

- 4px grid. Screen gutter 20px. Section gap 32px. Related items 8 to 12px.
- Radius scale (one scale only): 12 controls and rows, 16 groups and cards, 24 sheets and the pass, full for chips and the dock.
- Depth: three levels only. `flat` (hairline #E6ECF2), `raised` (0 1px 2px rgba(8,26,48,.06), 0 8px 24px rgba(8,26,48,.06)),
  `floating` (0 12px 32px rgba(8,26,48,.18)) for the dock, sheets and the pass. Shadows are navy-tinted, never grey.
- Surfaces vary by role: warm page, white grouped lists, navy stage, muted band, paper. No screen is a stack of identical cards.

## 6. Navigation (Nav Read)

```
NAV READ
platforms: Android + iOS (installed web app); desktop best-effort
tabs (5): Home · Discover · Business · Network · Profile
/m                      Home        → membership pass sheet, opportunities, Biz Connect, workspace
/m/discover             Discover    → /discover/[id] detail (website page until rebuilt), saved
/m/business             Business    → /m/business/invoice/new (full-screen flow, own close)
/m/network              Network     → Biz Connect room, chapter, members, referrals
/m/profile              Profile     → membership identity (pending rebuild)
sheets: membership pass (Home), filters (Discover), item editor (Invoice)
android back: default history; invoice flow confirms before discarding entered work
max taps to any core screen: 2
```

- Bottom dock: a floating, safe-area-aware bar with five labelled destinations, 56px high, labels always
  visible. The active tab is a navy pill. No hamburger, no sidebar, no website header or footer.
- Screen header: large serif title that scrolls with content; a compact top bar appears on scroll.
- Full-screen tasks (invoice) hide the dock and carry their own close button.

## 7. Components (src/mobile)

| Component | Notes |
|---|---|
| `Dock` | Bottom navigation. `aria-current`, 48px targets, safe-area padding. |
| `TopBar` | Logo or back, title on scroll, notifications and avatar. |
| `Pass` | Membership card, ID-1 ratio, navy gradient, gold hairline, real data only, verified tick only when KYC is verified by the backend. |
| `Sheet` | Native `<dialog>` bottom sheet with grabber, slide up, backdrop fade, focus trap, Escape and close button. |
| `Segmented` | Two to four options, sliding thumb. |
| `Chip` | Filter chips, 40px high, selected = navy with check. |
| `Countdown` | Serif numeral + unit, warning colour at 7 days or less, error on the day. |
| `GroupedList` | White group, 16 radius, hairline separators, chevron only on rows that open a screen. |
| `Stepper` | Quantity stepper, 48px buttons. |
| `Paper` | Live invoice document preview. |
| `Face` | Member avatar: real photo when the member has one, else initials on a navy tint. One style. |

## 8. Motion

- Press: scale 0.97 on pointer-down, 120ms ease-out, on every tappable element. No hover-only effects
  (`@media (hover: hover) and (pointer: fine)` only).
- Pass reveal: on first load the pass rises 16px and fades in (420ms, spring-like ease); tapping it opens the
  full pass sheet.
- Sheets: slide up 280ms `cubic-bezier(.32,.72,0,1)`, backdrop fade 200ms.
- Invoice steps: content slides 24px horizontally in the direction of travel, 240ms. Totals animate digit by digit
  (NumberFlow).
- Entrance animation only on the first screen element group, never on list rows.
- `prefers-reduced-motion: reduce` removes every transform animation; state changes stay instant.
- Haptics: `navigator.vibrate(8)` only for a confirmed save and a confirmed issue, where supported (Android).
- Success states (invoice issued, payment, verification) appear only after the server answers with success.

## 9. Platform conventions

- `viewport-fit=cover`, `env(safe-area-inset-*)` on the dock, top bar and sheets.
- `-webkit-tap-highlight-color: transparent`, `touch-action: manipulation`, `overscroll-behavior: contain`
  on inner scrollers, `100dvh` for full-screen flows.
- Inputs: correct `inputmode` (`decimal` for money, `numeric` for HSN and pincode, `tel`, `email`) and `autocomplete`.
- System share sheet via `navigator.share`, with copy-link fallback.
- Back gesture and the Android back button follow browser history; nothing overrides them.

## 10. Accessibility floor

- Targets at least 48px. Text contrast 4.5:1 (gold text uses `goldText`).
- Every icon-only button has an `aria-label`. Status is never colour alone (icon or word too).
- Headings in order; each screen has one `h1`.
- Works with 200% text size: no fixed heights on text containers.
- Reduced motion honoured everywhere.

## 11. Data honesty

- Only real BECCI data. Empty states say what is true and offer the next step.
- Features not built yet are marked **Pending**: Telugu language, first-run onboarding, SMS templates 8 to 10,
  Biz Connect chapter seats, the real admin support contact.
- Tender rows always show their source and closing date; relevance reasons never claim eligibility.

## 12. The four flagship screens (concepts)

### Home: the morning brief
A personal business headquarters that reads like a short briefing instead of a dashboard.
- Top: logo, notifications, avatar. A one-line serif greeting with the member's first name and the date.
- The **pass** as a wallet card. Tap opens the full pass in a sheet (number, plan, validity, QR link).
- **Four primary actions** as a single segmented control row under the pass: Explore tenders, Biz Connect,
  Create invoice, Find members.
- **Today's brief:** one sentence built from real data ("3 tenders that match your business close this week"),
  then a horizontal rail of opportunity tickets with countdowns.
- **Your chapter:** a navy band with the next meeting, faces of members, and the referral balance.
- **Workspace:** money first (unpaid invoice total as a big number), then quotations and the business profile as
  a grouped list.
- **Coming up:** events as date blocks.
- Psychology: one clear sentence lowers decision load; countdowns create honest urgency; the pass at the top
  reinforces belonging and status every time the app opens.
- Mobbin: N26 and Wealthfront home (hero number, quiet lists), Apple Wallet-style pass stacks, Luma event rows.

### Biz Connect: the room
Entering a private professional network, not a menu of tools.
- A deep navy **stage** with the chapter name in serif, its rhythm and venue, and a row of member faces.
- Referral **balance**: given and received as two numbers with a thin split bar.
- **Asks in the room:** members' open requirements written like messages, each with "I can help".
- **People:** horizontally scrolling business profile cards (face, name, business, trade, place) that open the member.
- **Events** for the chapter as tickets.
- Psychology: belonging (faces first), reciprocity (the balance), social proof (asks and replies).
- Mobbin: Timeleft join card, Patreon community header, Meetup attendees, Partiful RSVP.

### Tenders and opportunities: the deadline river
Business intelligence organised by time, not a government table.
- Search-first: a large search field at the top, then a **segmented control** (Tenders, Schemes, Business) and filter chips
  (state, closing in 7 days, saved).
- Rows grouped by how soon they close ("Closes this week", "Next two weeks", "Later"), each with a serif **countdown**
  numeral, the readable title, the buyer, the state and the source. Save is one tap.
- A **matched to you** strip at the top only when the curation engine has real matches, with its reasons.
- Psychology: urgency the member can trust (real closing dates, source on every row); saving reduces the fear of losing track.
- Mobbin: LinkedIn job tracker and save confirmation, Upwork saved jobs, Fiverr saved lists.

### Invoice creation: paper first
A guided invoicing app where the document itself is the interface.
- Full screen, its own close button, a thin progress line with step names.
- Steps: 1 Customer, 2 Items, 3 Dates and terms, 4 Review and issue. (The website's single long form becomes four
  short steps; the same server action saves it.)
- The **paper preview** stays on screen and updates as the member types; totals, CGST/SGST or IGST and round-off come
  from the same GST maths the server uses.
- Items are added in a bottom sheet with a quantity stepper and GST rate chips.
- Issue calls the existing server action. Only when it returns an invoice number does the success state appear, with
  Download PDF and Share.
- Psychology: what you see is what you send, so there is no fear of a mistake; short steps feel lighter than one form.
- Mobbin: Revolut Business new invoice and PDF preview, Jobber review and send, Shopify create order.

## Changelog
- 2026-12-27: first version. The previous attempt restyled website pages (commits ec3c295, 06653b7); both were
  reverted so the website is unchanged, and the mobile app moved to its own route tree.

## Revision 2 (after design critique)

Decisions that replace the earlier ones where they conflict.

- **Tab bar:** a solid full-width bar (white, hairline, 64px + safe area) instead of a floating pill, so it never
  floats over content. Active tab: navy label and a soft-blue indicator behind the icon. Labels 12px.
- **Membership on Home:** a compact identity strip (photo, name, number, status, "Card"). The full ID-1 card
  opens in the sheet with the details. The full card stays on Profile.
- **Home order:** identity → one primary action (Create invoice, or Find tenders for members who cannot
  invoice) + three shortcuts → Your business (unpaid total, open quotations, profile completion) → Matched /
  Closing soon rail → Biz Connect summary (chapter or join, referrals, latest requirement) → Coming up.
- **Deadlines:** words in toned pills ("Closes today", "3 days left", "Closes 18 Jan"); a month/day block in lists.
  No oversized "Today" numerals.
- **Biz Connect:** title + status pill instead of a tall hero. Then chapter card (next meeting) or a join card,
  three networking actions, the requirements feed, people rail, referral counts, chapters.
- **Invoice:** business details are checked before the flow starts (gate screen listing the real gaps). The live
  preview is a one-line summary under the header (customer, items, total) that opens the full invoice in a sheet;
  the full invoice shows inline on Review. Items have inline quantity steppers; edit and remove are in the item
  sheet. The sheet shows the line amount with the same calculation the server stores.
- **Class names:** every mobile utility class that could collide with a website global is prefixed `mx-`
  (`mx-btn`, `mx-card`, `mx-pill`, `mx-field`).
- **Numbers:** lining figures, not tabular (tabular figures render slashed zeros in both fonts).
- **Type floor:** body 16px, secondary 14–15px, captions 13px; nothing below 12px (tab labels, overlines).

## Revision 3 (overall look)

- **Brand band:** Home, Discover and Biz Connect open on a navy band (navy gradient, soft gold glow, faint gold
  arcs from the membership pass). The top bar is transparent over it with the white logo, and turns cream once
  the page scrolls. Status-bar colour is navy on these screens.
- **Rising sheet:** the cream content area rises over the band with 28px rounded top corners and a soft shadow.
- **Gold primary action:** the one main action on the band is gold on navy (Create invoice, Apply for Biz Connect).
- **Glass identity strip:** the membership strip on the band is translucent with a gold hairline.
- **Serif section titles** (Source Serif 4, 22px navy) across all sections.
- **Tinted icon wells:** gold, blue and sand wells behind shortcut icons, so the three shortcuts are told apart.
- **Opportunity ticket:** a perforated tear line with edge notches, source and state on the stub, and a thin
  urgency rule on the left edge (red ≤1 day, gold ≤7 days, blue later).
- **Motion:** sections rise in sequence once on load (60ms steps); the tab indicator grows in. Both are off
  under reduced motion.

## Revision 4 (surface colour system)

Brand values taken from the project, not guessed: navy #0A2352 (the fill of public/logo.svg and the website's
--color-navy), gold #C6A15B (--color-gold), gold text #7A5C22 / #7D5F1E.

Four directions were compared on real screens (Home, Discover, Biz Connect): A current cream #F7F5EF,
B cool grey #F1F3F6, C navy-tinted porcelain #EDF1F7, D all white with hairlines. **C was chosen**: cream made white
cards disappear (A); pure grey reads cold and generic (B); all white loses the card edges and hierarchy (D).
C is a very light tint of the brand navy, so the page belongs to BECCI and white cards separate cleanly.

| Token | Value | Use |
|---|---|---|
| --mx-page | #EDF1F7 | page background on every screen |
| --mx-surface | #FFFFFF | cards, lists, forms, sheets, invoice paper |
| --mx-muted | #E0E7F0 | segmented controls, muted pills |
| --mx-card-edge | #DAE2EC | 1px edge on every card and list |
| --mx-raised-shadow | 0 1px 2px / 0 6px 16px -6px, navy at 6–10% | restrained lift |
| band | #0A2352 flat | Home, Discover, Biz Connect header; no gradient, glow, arcs or glass |
| gold | #C6A15B | one primary action per band, the pass ring and hairline only |

Revision 3's gradient band, arcs, glass strip and strip sheen are removed. The membership card face (Profile and
the card sheet) keeps its own design, since it is the card itself. The status bar is navy on band screens and
#EDF1F7 elsewhere. The website's colours are untouched.

## Business and Profile tabs

- **Business:** navy band with "Waiting to be paid" and "Overdue" (both from the website's `listInvoices` summary,
  shown as words when zero) and the gold Create invoice action. Below: four tools (New quotation, Customers,
  GST reports, Invoice settings), Recent with an Invoices / Quotations switch (last five, status from
  `displayStatus`, "Part paid" when partly received), paid this FY or open quotation value, the member's
  businesses with profile completion, and Marketplace. Rows open the existing invoice and quotation pages.
- **Profile:** no band; the membership card is the hero on the light page. Then Membership facts (plan, status,
  validity, member since), Documents and identity with real states (certificate issued, KYC verified, Passport
  live), Account, and Coming later (Telugu, support contact: Pending).

## Inner pages (app screens, same backend)

These screens replace the website pages inside the app. Each one uses the website's own queries and server actions, so the totals, limits, validation and permissions are the same. A success message appears only after the server answers ok.

| App route | Replaces | Backend reused |
|---|---|---|
| `/m/business/invoices` | `/invoices` | `listInvoices`, `STATUS_TABS` (search, status chips, summary) |
| `/m/business/invoices/[id]` | `/invoices/[id]` | `getInvoice`, `listPayments`, issue / paid / part payment / reported payments / payment link / email / cancel / delete actions |
| `/m/business/quotes` | `/quotes` | `listQuotes`, `QUOTE_TABS` |
| `/m/business/quotes/[id]` | `/quotes/[id]` | send, accepted / declined / undo, make invoice (draft), share PDF, email, delete draft |
| `/m/notifications` | `/notifications` | the same query, grouping and "viewing marks read" behaviour; stored website links open the app screen (`src/mobile/links.ts`) |
| `/m/requirements`, `/m/requirements/[id]` | `/requirements` | `createRequirement`, `respondRequirement`, `updateRequirementStatus`, `reportRequirement`; replies are shown in full only to the poster |
| `/m/profile/edit` | `/profile?tab=profile` | the website's photo cropper and upload; mobile, email, address and privacy changes open the website's verified flows |

The invoice and quotation documents are drawn by `src/mobile/DocPaper.tsx` from `InvoiceView`, so they show the server's own figures and add nothing to them. The dock now hides only on `/m/business/invoice/new`.

Still on the website: editing a draft, credit notes, customers, GST reports, invoice settings, certificate, KYC, Passport, referrals, community and Biz Connect apply.

### Inner pages: mobile UI review pass

- Paying in full is a success moment: a green check (pops once after "Fully paid", not with reduced motion), "Paid in full" and the amount received, instead of "Settled ₹0.00".
- People in requirements show their profile photo where one exists, with initials as the fallback.
- Notification icons add finer cues (payment receipt, membership, certificate, requirement responses). The filter categories are unchanged.
- An empty notification list offers a next step (notification preferences, or "Show all" when a filter is on).
- Toasts sit above the dock instead of over it.

Inner pages and all app screens approved by the product owner on 28 Dec 2026 (review boards: tabs, create invoice, invoices, quotations, notifications / requirements / edit profile).
