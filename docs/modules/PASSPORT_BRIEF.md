# Module brief — Digital Passport (presentation package)
Issued by: Claude Code (senior engineer) · 2026-12-01 · Repository: `mkdhanush99/becci-web`, branch `claude/sleepy-sagan-ns1ovd`

## 0. Scope split (read first)
The Passport shows data from modules that are not built yet (businesses, catalogue, presence, networking, credentials, privacy). So:
- **Package (you):** pure presentation. React components and route pages that render a typed `PassportView` object (§5), plus print layouts for the PDF. Use fixture data only.
- **Claude Code (in parallel):** data assembly, server-side privacy filtering, slugs, QR generation, PDF rendering, share/revoke actions, routes wiring and tests.
Do **not** write database queries, server actions, API routes, auth checks or `fetch` calls.

## 1. Source of truth
- Figma file `y1VDrC77dlWtHoWtphn4qO`, page **11 — Digital Passport**. Reproduce these frames; do not redesign them.
  S0 Passport hub (18:648 desktop / 41:3057 mobile) · S1 Configure + live preview (18:1132 / 41:3380) · S2 Public Passport, business owner (16:2 / 17:340) · S2 Student, adaptive (40:1677 / 17:254) · S3 Member-only Passport (40:2127 / 17:435) · S2-Pr members-only gate (40:2586 / 17:535) · S2-Pr not available (40:2612 / 17:576) · S4 Share controls (dialog 40:2633 / bottom sheet 17:601) · S5 QR (dialog 40:2745 / 17:661) · S6 PDF preview (19:1690 / 41:3599) · S6 PDF pages: cover (19:1324), enterprise + catalogue (19:1555), networking/credentials/presence (19:1625), student cover (19:1668).
- Responsive frames (page 14): S2 at 1920 (25:34), 1024 (25:200), 768 with the rail becoming a bottom bar (25:618), 360 (25:1032) and 430 (25:1089).
- Design system: page 04 (already implemented in code, §3).

## 2. Framework and conventions (actual repository)
- Next.js **15.5** App Router, React **19.1**, TypeScript strict, Tailwind CSS **v4** (CSS-first `@theme` in `src/app/globals.css`; there is no `tailwind.config`). No CSS modules, no styled-components, no new UI libraries.
- Dependencies already installed and allowed: `react`, `next`, `lucide-react` (do not use it — use our `<Icon>`), `motion` (only for 150–200 ms state transitions, honouring reduced motion). **No new npm dependencies.**
- Server Components by default. Mark a file `"use client"` only where it needs state or effects (share sheet, copy button, tabs).
- Import alias `@/` → `src/`. 2-space indent, double quotes, semicolons. Named exports for components; route pages use `export default`.
- Fonts are already loaded: Onest (UI) and Source Serif 4 (display/Passport). Use them only via the classes below.

## 3. Design system to reuse (do not duplicate)
**Tokens** (Tailwind utilities, names match the Figma variables): `bg-bg-page` `bg-bg-surface` `bg-bg-subtle` `bg-bg-muted` `bg-bg-accent-soft` `bg-bg-inverse` `bg-bg-inverse-raised` · `text-text-primary|secondary|tertiary|accent|gold|on-inverse|on-inverse-muted` · `bg-action-primary` `hover:bg-action-primary-hover` · `border-border-subtle|default|strong|focus` · `bg-signature-gold` `bg-signature-gold-deep` · `status-success|warning|error|info` (+ `-bg`) · radius `rounded-ds-sm|md|lg` (4/8/12) · `elev-overlay`, `elev-document` (Passport document only) · `ds-motion`.
**Text styles:** `t-display-xl|l|m` (Source Serif 4), `t-quote`, `t-h1…t-h4`, `t-body-l|m|s`, `t-body-m-strong`, `t-body-s-strong`, `t-label-m|s`, `t-overline`, `t-caption`.
**Components** — import, do not copy:
- `@/design/ui`: `Icon` (57 Figma icons; see `src/design/icon-data.ts` for names), `Logo` (navy/white), `Button`, `ButtonLink`, `btnClass`, `TextField`, `SelectField`, `FieldShell`, `VisibilityPill` + `VIS` + type `Vis`, `StatusPill` + type `Tone`, `Alert`, `TrustNote`, `Progress`, `Avatar`, `Card`, `PageHeader`, `MemberPage`, `GroupList`, `ListRow`, `EmptyState`, `SkeletonList`, `StatementBand`, `cx`.
- `@/design/interactive` (client): `Checkbox`, `Radio`, `Toggle`, `Chip`, `ChipGroup`, `RoleCard`, `VisibilityMenu`, `Dialog` (renders as a bottom sheet below `md`), `Toast`, `Tabs`, `OtpInput`, `UploadTile`.
- `@/design/shell`: `MemberShell` + `NAV`. Member pages already render inside it through `src/app/(member)/layout.tsx`, so your member pages must **not** render their own sidebar or tab bar.
Rules: never hard-code hex colours, font families or shadows. Gold appears only as the signature line and Passport ornaments — never on buttons, links or chrome. Status is always dot or icon plus text, never colour alone.

## 4. Components to add (your deliverables)
All go in `src/design/passport/` unless noted:
| File | Export | Figma | Notes |
|---|---|---|---|
| `PassportDocument.tsx` | `PassportDocument({ view, variant: "public" \| "member" })` | S2 / S3 | Server component. Header band ("B E C C I  D I G I T A L  P A S S P O R T", avatar, name, headline, place, Passport ID, roles, "Registered with BECCI"), QR panel, then the sections in `view.sections` order. **Omit empty sections entirely** — no "N/A" |
| `sections/*.tsx` | `AboutSection`, `EnterpriseSection`, `CatalogueSection`, `ServicesSection`, `NetworkingSection`, `CredentialsSection`, `PresenceSection`, `EducationSection`, `MembersOnlySection` | S2/S3 | One file per section. Each takes its slice of `PassportView` |
| `SectionRail.tsx` | `SectionRail` | S2 desktop rail → bottom bar at 768 (25:618) | Anchor navigation. Client component (active section) |
| `EnquiryCta.tsx` | `EnquiryCta({ href, name })` | S2 "Get in touch" | Shows the privacy line: "{name}’s phone and email are not shown…" |
| `PassportGate.tsx` | `MembersOnlyGate`, `NotAvailable` | S2-Pr | |
| `PassportHub.tsx` | `PassportHub({ hub })` | S0 | Uses `Card`, `ListRow`, `StatusPill` |
| `PassportConfigurator.tsx` | `PassportConfigurator({ config, preview, onChange })` | S1 | Client. Section toggles + order + "Lead with". Calls `onChange(next: PassportConfig)` — **no persistence code** |
| `ShareSheet.tsx` | `ShareSheet({ open, onClose, link, onCopy, onRevoke })` | S4 | Uses `Dialog` |
| `QrPanel.tsx` | `QrPanel({ qrSvg, link, size })` | S5 | Renders a **server-supplied SVG string** (`qrSvg`). Do not generate QR codes in the package. Use a placeholder SVG in fixtures |
| `pdf/PdfPages.tsx` | `PdfPages({ view })` | S6 pages | Print layout at A4 (595×842 pt → `@page { size: A4; margin: 0 }`, each page `w-[210mm] h-[297mm]`). Page breaks between sections, no empty sections, footer on every page with "Generated {view.generatedAt} · snapshot — changes after this date are not reflected" and the Passport ID |
| `pdf/PdfPreview.tsx` | `PdfPreview({ view, onGenerate, onDownload, lastGenerated })` | S6 preview | Includes the notice that a downloaded PDF cannot be recalled |
| `fixtures.ts` | `businessOwnerView`, `studentView`, `memberOnlyView`, `hubFixture`, `configFixture` | — | Sample content copied from the Figma frames, clearly fictional |

Pages (thin wrappers; the data source is swapped by Claude Code at adoption):
- `src/app/(member)/passport/page.tsx` → S0 · `src/app/(member)/passport/configure/page.tsx` → S1 · `src/app/(member)/passport/pdf/page.tsx` → S6 preview
- `src/app/p/[slug]/page.tsx` → S2/S3/S2-Pr. Public route **outside** the member shell. Use its own minimal top bar (Logo + "Digital Passport" + "Sign in"), as in frame 16:2.
- `src/app/p/[slug]/print/page.tsx` → `PdfPages` (Claude Code renders it to PDF server-side)
Each page must read its data through **one** function call, imported from `@/lib/passport` (`getPassportView`, `getPassportHub`, `getPassportConfig`). Ship a stub `src/lib/passport.stub.ts` that returns the fixtures; Claude Code replaces it with the real module.

## 5. Data contract (TypeScript — do not change field names)
```ts
// src/lib/passport-types.ts  (you create it exactly like this; Claude Code owns it after adoption)
export type PassportSectionKey = "about" | "enterprise" | "catalogue" | "services" | "hours" | "locations" | "networking" | "credentials" | "presence" | "education" | "membersOnly";
export type Badge = { kind: "self-declared" | "verified"; label: string };   // "verified" never appears in P0
export type PassportView = {
  status: "live" | "hidden" | "suspended" | "revoked";
  audience: "public" | "member";                 // which filtered view this is (server decides)
  slug: string; url: string;                     // e.g. "lakshmi-murthy", "https://passport.becci.in/lakshmi-murthy"
  passportId: string;                            // "BDP-TS-2026-000184"
  generatedAt?: string;                          // ISO; PDF only
  person: { name: string; headline: string; place: string | null; avatarUrl: string | null; roles: string[]; registeredSince: string };
  qrSvg: string;                                 // server-generated SVG markup encoding only `url`
  sections: PassportSectionKey[];                // display order; only non-empty, permitted sections are present
  about?: { title: string | null; body: string };
  enterprise?: { name: string; category: string | null; constitution: string | null; established: string | null; serves: string | null; registrations: { label: string; maskedValue: string; badge: Badge }[] };
  catalogue?: { items: { name: string; variant: string | null; price: string | null; priceNote: string | null; imageUrl: string | null; enquireHref: string | null }[]; totalPublic: number; viewAllHref: string | null };
  services?: { items: { name: string; detail: string | null }[] };
  hours?: { lines: string[]; serviceArea: string | null };
  locations?: { lines: string[] };               // never a residential address
  networking?: { offer: string[]; seek: string[]; availability: string | null };
  credentials?: { items: { title: string; issuer: string | null; year: string | null; badge: Badge }[] };
  presence?: { links: { label: string; display: string; href: string }[] };
  education?: { institution: string; course: string | null; completion: string | null };
  membersOnly?: { fields: { label: string; value: string }[] };  // present only when audience === "member"
  enquiryHref: string | null;                    // null hides the CTA
};
export type PassportHub = { view: PassportView; sharedCount: number; privateCount: number; lastChanged: string; pdf: { lastGenerated: string | null; pages: number | null }; audienceSummary: string };
export type PassportConfig = { leadWith: string; sections: { key: PassportSectionKey; label: string; on: boolean; count: number | null; note: string | null }[] };
```

## 6. Interactions
- S0: copy link (`navigator.clipboard`, then `Toast` "Link copied"), open public view in a new tab, open the share sheet, open the QR dialog, go to configure, go to PDF.
- S1: toggle sections, reorder them (up/down buttons, keyboard accessible; drag optional), change "Lead with", and a Public / Members tabbed live preview. Empty sections show "hidden automatically" and their toggle is disabled.
- S4: copy link; "Regenerate link" with a destructive confirm (`Dialog tone="destructive"`) that explains old links and QR codes stop working; calls `onRevoke()`.
- S5: show the QR at 240 px (mobile) or 280 px (desktop), plus a download-PNG/SVG button that calls a prop (`onDownload`).
- S2: the section rail scroll-spy highlights the current section. The enquiry CTA links to `view.enquiryHref`.
- Motion: 150–200 ms ease-out only, wrapped for `prefers-reduced-motion`. No ambient animation.

## 7. Privacy and security rules (non-negotiable)
- Render only what is in `PassportView`. Never derive, guess or show DOB, age, gender, parent's name, caste/community, Aadhaar, residential address, private phone or private email. These fields do not exist in the contract; do not add them.
- No client-side hiding of sensitive data. If something must not be shown, it must not be in the props.
- The QR and the share link contain only `view.url`.
- No third-party scripts, fonts, analytics, embeds or remote images. Images come only from `imageUrl`/`avatarUrl` props (same-origin).
- No `dangerouslySetInnerHTML`, except for `qrSvg` in `QrPanel` (server-generated, trusted).
- No `localStorage`/`sessionStorage`.
- `robots`: public Passport pages export `metadata` with `robots: { index: false }` until BECCI decides on indexing.

## 8. Responsive requirements
Test at 360, 390, 430, 768, 1024, 1440 and 1920. S2 content max-width is 1200, centred at 1920. The section rail becomes a bottom bar below 1024. No horizontal scroll at 360. Touch targets are at least 44 px. Text inputs are 16 px. Print pages are exact A4.

## 9. Visual specification highlights
- Public Passport header: `bg-bg-inverse` band, white serif name (`t-display-l` desktop / `t-display-m` mobile), letter-spaced overline in `text-text-on-inverse-muted`, gold `h-0.5 w-12 bg-signature-gold` signature line under the name.
- Body: `bg-bg-page`. Sections are cards (`rounded-ds-lg border border-border-default bg-bg-surface`), each with a `t-overline text-text-tertiary` label and a `t-h3` title. The document container uses `elev-document`.
- Self-declared facts use `StatusPill tone="self"`. Visibility uses `VisibilityPill`. Avatars use `Avatar`.

## 10. Acceptance criteria (Claude Code verifies at adoption)
1. `npx tsc --noEmit` and `npx eslint src --quiet` pass. No new dependencies in `package.json`.
2. Only files listed in §4/§5 are added. **None** of the protected files (§11) are modified.
3. Every Figma frame in §1 has a matching state, reachable with the fixtures. Include `/passport-fixtures` (dev-only page, `notFound()` when `APP_ENV=production`) that renders every state.
4. With `businessOwnerView`, `studentView` (no enterprise, catalogue or credentials) and a view where every optional section is undefined, there are no empty headings, no "undefined" and no layout gaps.
5. No visual difference from the Figma frames beyond 4 px in spacing at 1440 and 390. Fonts, colours and radii come from tokens only.
6. Lighthouse accessibility is at least 95 on `/p/[slug]` with fixtures. Keyboard reaches every control. Focus ring visible. Dialog traps focus and closes on Esc.
7. Print preview of `/p/[slug]/print` shows correct A4 pages with breaks and footers.
8. No sensitive field names appear in the code (grep for `dob`, `aadhaar`, `caste`, `community`, `address`, `gender`, `father`, `mother` must return nothing inside `src/design/passport` and `src/app/p`).

## 11. Protected — must not be changed
`src/app/globals.css`, `src/app/layout.tsx`, `src/design/ui.tsx`, `src/design/interactive.tsx`, `src/design/flow.tsx`, `src/design/shell.tsx`, `src/design/icon-data.ts`, `src/lib/*` (except creating `passport-types.ts` and `passport.stub.ts`), `prisma/*`, `src/app/(member)/layout.tsx`, all existing routes (`register`, `verify-otp`, `sign-in`, `account-recovery`, `onboarding`, `(member)/dashboard|settings|notifications|verification|profile`, `admin`, `app`, `join`, the public website pages), `package.json`, `next.config.ts`, and all docs except a new `docs/modules/PASSPORT_PACKAGE_NOTES.md`.
If you need a design-system change (a missing icon or token), list it in `PASSPORT_PACKAGE_NOTES.md` and do not edit the file.

## 12. Delivery format
A zip or git branch containing exactly the file tree in §4/§5 at repository-relative paths:
```
src/design/passport/**            src/lib/passport-types.ts       src/lib/passport.stub.ts
src/app/(member)/passport/**      src/app/p/[slug]/**             src/app/passport-fixtures/page.tsx
docs/modules/PASSPORT_PACKAGE_NOTES.md   (frame-by-frame mapping, known gaps, requested DS changes)
public/passport/**                (optional: SVG ornaments from Astra — tokens only, ≤ 20 KB each, no raster text)
```
Screenshots: put PNGs at 1440 and 390 for every state in `docs/modules/passport-screens/`.
No `node_modules`, no lockfile changes, no `.env`.
