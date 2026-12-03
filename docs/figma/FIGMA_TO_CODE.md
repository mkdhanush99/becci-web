# Figma → code mapping and completion report

Source of truth: Figma file **BECCI Digital Passport** (`y1VDrC77dlWtHoWtphn4qO`). There are 17 pages; the full frame list is in `frame-inventory.txt`.
Reference renders of the imported frames are in `docs/figma/frames/`.
Status: **Done** = built, wired to the backend and tested in the browser at 1440 and 390 · **Partial** = UI built, logic partly done · **Todo** = not started.

## Design system (page 04)
| Figma | Code | Status |
|---|---|---|
| Colour / type / spacing / radius variables | `src/app/globals.css` (`@theme` tokens named 1:1, `t-*` text-style utilities) | Done |
| Fonts: Onest (UI), Source Serif 4 (display) | `src/app/layout.tsx` (next/font) | Done |
| Icon/* (57, Lucide-derived 1.75 stroke) | SVGs in `src/design/figma-assets/icons/`; generated into `src/design/icon-data.ts`; rendered by `<Icon>` | Done |
| Brand/Logo navy + white | `public/brand/becci-logo-{navy,white}.svg`, `<Logo>` | Done |
| Button, Field (Text/Select/Search), Visibility, Status, Alert, Trust note, Progress, Avatar, List row, Empty state, Skeleton, Statement band | `src/design/ui.tsx` | Done |
| Checkbox, Radio, Toggle, Chip, Role card, Visibility menu, Dialog (sheet on mobile), Toast, Tab, OTP input, Upload tile | `src/design/interactive.tsx` | Done |
| Registration top bar + phase rail, mobile top bar + progress | `src/design/flow.tsx` | Done |
| Shell/Sidebar (7:96), Mobile tab bar (7:345) + More sheet | `src/design/shell.tsx`, layout `src/app/(member)/layout.tsx` | Done (Mobile top bar 7:346 comes with the first inner page) |

## Screens → routes
| Figma screen (desktop / mobile) | Route | Module | Status |
|---|---|---|---|
| A1 Registration landing (8:2 / 9:480) | `/register` | Registration | Done |
| A2 Step 1 You (8:74), Step 2 Contact + errors (8:191), Step 3 Where you live + community search (9:498) | `/register/details` | Registration | Done |
| A2-R Review and consent (8:286 / 30:921) | `/register/details` (step 4) | Registration | Done |
| A3 OTP, errors, loading/resend (8:391 / 9:562, 9:600, 24:1390) | `/verify-otp` | Authentication | Done |
| A3-D Mobile already registered (30:730 / 9:663) | `/register/already-registered` | Authentication | Done |
| A4 Registration completed (8:460 / 9:705) | `/register/complete` | Registration | Done |
| A0 Sign in (30:655 / 9:833) | `/sign-in` | Authentication | Done |
| A5 Account recovery (30:809 / 24:1328) | `/account-recovery` | Authentication | Done (request stored; admin queue Todo) |
| B1 Profession selection + remove-role dialog (9:183 / 9:749, 24:2015) | `/onboarding/profession` | Onboarding | Done |
| B2 Aspirations (9:374 / 30:1002) | `/onboarding/aspirations` | Onboarding | Done |
| C1–C3 Student · D1–D3 Homemaker · E1–E3 Self-employed/Artisan · F1–F2 Salaried (+ Retired, Other — no Figma frame, same pattern) | `/onboarding/[role]?step=n` (schemas in `src/lib/profiles.ts`) | Onboarding | Done (C1/D1/E1/F1 visually matched; step 2–3 field sets taken from the frame text — confirm against frames C2, C3, D2, D3, E2, E3, F2) |
| T1 Dashboard returning (22:2 / 22:728) + new registrant (22:819) | `/dashboard` | Member | Done |
| T2 Profile completion (22:507 / 44:1450) | `/profile/completion` | Member | Done |
| T3 Notifications (44:766 / 22:893) | `/notifications` | Member | Done |
| T4 Account settings (44:992 / 22:986) + sub-pages mobile change (OTP to new number), email, devices, communication, deactivate/delete request, data download | `/settings`, `/settings/{mobile,email,devices,communication,delete,download}` | Account | Done (sub-pages have no Figma frame; built from Field/List row/Dialog patterns) |
| R0 Verification — not available (44:1225 / 22:1083) + membership-review document statuses | `/verification` | Verification | Done |
| G0 My businesses (11:9) + make-primary sheet (24:3873) | `/businesses` | Businesses | Done |
| G1 Create business (34:847 / 11:1002) | `/businesses/new` | Businesses | Done |
| G2 Business identity (11:555 / 34:1480) | `/businesses/[id]/identity` | Businesses | Done |
| G3 Category, hierarchical, multi (34:998 / 11:1041) | `/businesses/[id]/category` | Businesses | Done |
| G4 Constitution (34:1167 / 11:1101) | `/businesses/[id]/constitution` | Businesses | Done |
| G5 Registrations, conditional and private (11:799 / 34:1789) | `/businesses/[id]/registrations` | Businesses | Done |
| G6 Description (34:1334 / 11:1156) | `/businesses/[id]/description` | Businesses | Done |
| H1 Catalogue overview (12:16 / 37:2816) | `/businesses/[id]/catalogue[?tab=services]` | Businesses | Done |
| H2 Product form — drawer / full-screen task (12:437 / 37:3004) | drawer on `/businesses/[id]/catalogue` | Businesses | Done |
| H3 Service form (37:1123 / 24:3003) | `/businesses/[id]/catalogue/service/{new\|id}` | Businesses | Done |
| H4 Manage catalogue — groups and order (37:1428 / 12:1175) | `/businesses/[id]/catalogue/manage` | Businesses | Done |
| N1 Digital presence + add-link sheet (13:9 / 37:4547, 13:653) | `/presence` | Digital presence | Done |
| O1–O2 Networking offer and seek (13:317 / 37:4388) | `/networking` | Networking | Done |
| O3 Availability (37:3838 / 13:541) | `/networking/availability` | Networking | Done |
| O4 Scope and visibility (37:4101 / 13:585) | `/networking/scope` | Networking | Done |
| L1 Gallery and portfolio (12:927 / 37:3257) | `/businesses/[id]/gallery` | Businesses | Done |
| L2 Album detail (37:2249 / 24:3099) | `/businesses/[id]/gallery/[albumId]` | Businesses | Done |
| I1 Documents and rate cards (37:1713 / 12:1258) | `/businesses/[id]/documents` | Businesses | Done |
| P1 Privacy overview + P2 visibility menu (20:16 / 39:1087, 20:447 / 39:1328) | `/settings/privacy` | Privacy | Done |
| P3 Profile visibility + hide confirmation (39:834 / 21:965) | `/settings/privacy/visibility` | Privacy | Done |
| M1 Credentials and achievements (37:2537 / 12:1391) | `/profile/credentials` (reached from Profile completion; My profile nav is still Soon) | Home | Done |
| J1 Operating hours (12:711 / 37:3155) | `/businesses/[id]/hours` | Businesses | Done (pattern-matched; Figma PNG not available) |
| K1/K2 Locations and service area (37:1981 / 12:1322) | `/businesses/[id]/locations` | Businesses | Done (pattern-matched; Figma PNG not available) |
| G0–G6 Business builder | `/businesses`, `/businesses/new`, `/businesses/[id]/*` | Business | Todo |
| I1, L1–L2, M1 Catalogue & portfolio | `/businesses/[id]/catalogue` … | Catalogue | Todo |
| N1 Digital presence · O1–O4 Networking | `/presence`, `/networking` | Presence | Todo |
| Q1 Enquiry form + errors + sent (39:994 / 21:656, 21:770, 21:735) | `/p/[slug]/enquire`, `/p/[slug]/enquire/sent` | Enquiries | Done |
| Q2 + Q3 Enquiry inbox, empty state, detail and reply (21:457 / 39:1394, 21:832, 21:896) | `/enquiries` (`?status=`, `?id=`) | Enquiries | Done |
| S0 Passport hub (18:648 / 41:3057), S4 Share (40:2633 / 17:601), S5 QR (40:2745 / 17:661) | `/passport` (share, QR and visibility are dialogs on the hub) | Passport | Done |
| S1 Configure + live preview (18:1132 / 41:3380) | `/passport/configure` | Passport | Done |
| S2 Public (16:2 / 17:340), S2 student (40:1677 / 17:254), S3 member-only (40:2127 / 17:435), S2-Pr gates (40:2586 / 17:535, 40:2612 / 17:576), responsive 360–1920 (25:*) | `/p/[slug]` (+ `/p/[slug]/pdf` visitor PDF when allowed) | Passport | Done |
| S6 PDF preview (19:1690 / 41:3599) + PDF pages (19:1324, 19:1555, 19:1625, 19:1668) | `/passport/pdf`, `/api/passport/pdf` (server-generated A4 PDF) | Passport | Done |
| U0 Admin MFA sign-in, U1 Dashboard, U2 Member search, U3 Member record, U4 Master data, U5 Moderation, U6 Audit, U7 Admin users/roles, U* phone guard | `/admin/sign-in`, `/admin`, `/admin/members`, `/admin/members/[id]`, `/admin/master-data`, `/admin/moderation`, `/admin/audit`, `/admin/users` (+ `/admin/enquiries`) | Administration | Done (deviations 31–35) |
| (no Figma frame) Verification centre queues | `/admin/verifications` | Admin | Todo, built from U3/U5 patterns |

## Implementation gaps and deviations (smallest corrections)
1. **Documents in registration.** Figma A2 has no upload step. The client brief makes the Aadhaar document and community certificate mandatory for individual applicants. They were added to A2 step 3 as a "Documents for membership review" card, built from the Figma Upload tile and Trust note components.
2. **Individual or business applicant.** Figma has no selector. A "Registering as" radio was added to step 1; business applicants also give the business name and their role, and upload a business proof or authorisation letter in place of Aadhaar.
3. **Address fields.** A2-R shows "Address · Private — 4 lines", but the step-3 frame shows only state, district and community. Four address fields were added: street, area, city and PIN code.
4. **OTP length.** Figma uses a 6-digit code (production). The development test code is `1234`. It is accepted only outside `APP_ENV=production`, and staging needs `ALLOW_TEST_OTP=true`.
5. **A2-R privacy checkbox.** In Figma the label overflows the card. It now wraps.
6. **Retired role.** The Figma note says "awaiting BECCI decision Q6". It is included as a client-approved MVP role.
7. **Retired / Other onboarding.** Figma has no frames for these. They use the C–F pattern, with fields from the PRD.
8. **Business owner role.** Hands off to the Business builder (G1, `/businesses/new`) after the other roles' profiles.
9. **Dashboard shows real data only.** Figma T1 has sample enquiries, a published Passport with QR, and 'View my Passport' / 'Share'. Those modules are not built yet, so the hero reads 'welcome back' (not 'your Passport is live'), the Passport card says 'Not published', and unbuilt next steps show 'Soon'. Each switches to the Figma version when its module lands.
10. **Navigation for unbuilt modules.** Sidebar and tab-bar items keep the Figma order and labels. Unbuilt ones are disabled and marked 'Soon' (master prompt §11). Enable one by setting `ready: true` in `NAV` in `src/design/shell.tsx`.
11. **Sign out** was added at the bottom of the sidebar and in the More sheet; Figma has no sign-out on these frames.
12. **Profile completion** uses the Figma T2 weighted sections; the dashboard uses the same number. Each non-business role adds a '{Role} profile' section (weight 15). Sections of unbuilt modules show 'Soon'.
13. **R0** also lists the member's own membership-review documents with their review status (client brief M08/M09). Acceptance here is not a verification badge.
14. **Gold.** Used only as the signature line, as Figma specifies. Never on buttons or chrome.
15. **Business switcher** (sidebar card "Personal profile ▾" in G frames) is not built; the sidebar keeps the member card. Businesses are switched from My businesses.
16. **Business sections rail.** Figma G2–G6 have no section navigation. A "Sections" list was added at the right on screens ≥1280 px. In set-up mode Save moves to the next section (G1→G2→…→G6), as the frames' order implies.
17. **Registrations edit.** Figma G5 shows rows with "Add" but no editor. Add/Edit opens a Dialog (number + visibility). Visibility changes on a row save immediately; the page Save continues.
18. **G0 catalogue counts** ("Catalogue: 12 items") are omitted until the catalogue module exists. The category names are shown in their place.
20. **Catalogue reorder.** Figma offers drag or "⋯ → Move up / Move down"; only the keyboard-accessible menu is built (no drag).
21. **Product availability.** H1 shows In stock / Seasonal / Made to order / Out of stock but H2 has only a Seasonal toggle; an Availability select was added to the drawer.
22. **Featured star** uses the warning tone, not gold (gold is reserved for the Passport signature).
23. **Link check.** Figma N1 says "We check the link opens". No outbound request is made (it would allow server-side request forgery); links are format-checked and rebuilt on the platform's own domain, and the copy says "We check the link format". The Figma "link did not open" error becomes a format error.
24. **Networking entry to O3/O4.** O1 has no link to O3/O4; two rows ("What are you open to right now?", "Where and who") were added under the cards.
25. **Business website in N1** is the G2 identity field: N1 shows it and changes its visibility; editing goes to Business identity.
26. **P1 rows follow real data.** "Name and photo" is shown as Name, locked Public (the Passport always carries the name; no photo upload yet). Mobile/email allow Contact on request / Private only (never on the Passport). "Business address" is omitted until locations (K1/K2) exist. Registrations link to G5 instead of one pill. "Preview as visitor" is omitted until the Passport UI is adopted.
27. **Active nav = most specific match** (`/settings/privacy` lights Privacy, not Settings).
28. **Gallery and documents are owner-only for now.** Photos and PDFs are served only to the owner (`/api/media/{id}`) because file checking/virus scanning does not exist yet (Figma Upload tile note); visibility choices are stored and will apply once public serving is built. The Passport contract has no gallery or documents section, so nothing is sent there.
29. **Upload progress** shows a spinner/indeterminate bar, not a percentage (uploads use `fetch`, which has no upload progress). Figma's "then checking for viruses" copy is omitted because no scan runs.
30. **I1 page action** is "Done" (returns to My businesses): each document saves immediately, so there is nothing to Cancel/Save in bulk.
19. **Category browse.** With an empty search, group chips let the member browse (Figma shows search results only).

## Validation (registration module)
`node scripts/e2e-registration.cjs <outdir>` was run against `next dev` at 1440×960 and 390×844. It covers: the full flow, the step-1 and step-2 error summaries, community search, both uploads, required consent, wrong-OTP state, test OTP, the completion ID, B1 multi-role with primary, and B2 chips. Result: no console errors. Visual check against the frames in `docs/figma/frames/`: layout, type, colour and spacing match.

## Validation (M04 onboarding)
`node scripts/e2e-onboarding.cjs <outdir>` (after the registration test) was run at 1440 and 390: remove-role dialog, artisan (primary) → homemaker → salaried, required-field errors, conditional reveal, chips, add-item list, autosave, hand-off to `/dashboard`. Result: no page errors.

## Validation (shell + T1)
`node scripts/e2e-dashboard.cjs <outdir>`, for a returning member and a new registrant at 1440 and 390: shell, tab bar, More sheet, sign out, and session revoked after sign-out. Result: no page errors.

## Validation (G0–G6 Business builder)
`scripts/e2e-business.cjs` at 1440 and 390: create → identity (logo upload, validation keeps typed values) → category search (2 picked) → constitution → registrations (FSSAI format error, FSSAI public, PAN fixed "Never shown", plain numbers absent from page and DB) → description → My businesses at 100% / Primary. Passport shows the enterprise and only the public registration; members-only hides it publicly. Archive/restore, visibility sheet, other member gets 404 on the business URL, no horizontal scroll at 390, no page errors.

## Validation (H1–H4 Catalogue)
`scripts/e2e-catalogue.cjs` at 1440 and 390: groups created in H4 → product drawer (empty-name and range errors keep typed values incl. selects, photo upload, featured) → private product → edit prefill → Move down → feature toggle → group filter → service form (validation, per-person price) → Passport: featured first, private item and its price absent, service listed → move item between groups → delete with confirm → another member gets 404 on the catalogue and the photo → no horizontal scroll at 390, no page errors.

## Validation (N1 + O1–O4)
`scripts/e2e-presence.cjs` at 1440 and 390: business website listed, Not-added rows, add-link validation (misspelt host), Facebook (business), WhatsApp (contact on request, masked; full number never in page), LinkedIn personal set to BECCI members; Passport: public sees Website + Facebook only, no wa.me, member sees LinkedIn; remove link; offer/seek chips + Save, availability, scope; Passport networking = chosen offer, members-only seek hidden, "Accepting orders · South India"; no horizontal scroll, no page errors.

## Validation (T2/T3/T4/R0)
`node scripts/e2e-account.cjs <outdir>` at 1440 and 390: all four pages render; email validation and save; communication toggle; sign out everywhere else (the second device is signed out); JSON data export; mobile change via OTP and back; deactivation request (idempotent). Result: no page errors.

## Administration (U0–U7) deviations

31. **U0 step 1 is the registered mobile and SMS OTP, not a password.** The platform has no passwords. Step 2 is a real TOTP authenticator code (RFC 6238). It has replay protection, and accounts lock for 30 minutes after 5 failures. First sign-in shows an enrolment QR. The secret is stored AES-GCM encrypted.
32. **U4 master data.** Communities and Membership categories are database lists, live and editable (audited). The other lists ship with the release and are read-only. The versioned draft/publish store is pending decision Q6, and "Import CSV" is omitted until then. Export works for every list.
33. **U5 Links tab.** No member or visitor reporting route exists yet for presence links, so the tab shows an honest empty state. The sources are reported listings and catalogue items, new pending listings and escalations.
34. **U7 permission matrix.** It is enforced server-side exactly as shown, from `src/lib/admin-roles.ts`. The legacy operations pages (applications, programmes) are limited to Super admin and Membership officer.
35. **Legacy admin pages.** They are now inside the U-series shell under "Membership operations" and "Programmes", and restyled through scoped `.bdp-admin` overrides. The old Applications queue moved from `/admin` to `/admin/applications`.
36. **Passport (S0–S6).** The S2 "Get in touch" card and catalogue "Enquire" links are hidden until Enquiries (Q1–Q3) exist, because `enquiryHref` is null. The section rail is not shown: the 16:2 frame has none, and sections are anchors. S1 reorders with up/down buttons (keyboard accessible), not drag. S1 has Public and BECCI-members preview tabs, without "Only me". "Report this profile" opens an email to grievance@becci.in, because there is no in-app report route for Passports. The S0 hub adds a "Field visibility" row that links to Privacy.
37. **S6 PDF** is generated on the server with pdf-lib, using embedded Onest and Source Serif 4 (OFL) and a vector QR. It needs no browser on the host. PDFs are not stored: "Generate" records a numbered snapshot (version, pages, audited) and downloads it. The preview is the same PDF in an iframe on tablet and desktop. On phones the settings come first, as in 41:3599.

## Validation (S0–S6 Passport)
`node scripts/e2e-passport-ui.cjs <outdir>` (production build). It covers:
- **S0 hub** at 1440.
- **S4 share:** copy link (checked against the clipboard) and the public PDF switch.
- **S5 QR:** shows the SVG and downloads the PNG.
- **S2 public page** as a visitor:
  - no mobile, Aadhaar, DOB or community details;
  - `noindex`;
  - "Save PDF" returns a real PDF;
  - no horizontal scroll at 360, 390, 430, 768, 1024 and 1920.
- **S1 configure:** turning a section off and moving it removes it from the public API; turning it back on restores it.
- **S6:** "Generate PDF" downloads a real PDF and records the version and audit. `pdftotext` finds the name, "Snapshot vN" and "Page 1 of N", and no sensitive data.
- **Members-only gate:** the visitor sees no name. Signing in with `?next=/p/{slug}` returns the member to the S3 view at 390, and a foreign `next` is ignored.
- **Hidden:** shows "not available" to visitors, and the visitor PDF returns 404.
- **Public PDF switch off:** the visitor PDF returns 404.
- **Regenerate link:** uses a destructive confirm. The old link returns 404 and the `passportQr` email is queued.
- **Phone width:** the hub, configure and PDF pages at 390 have no horizontal scroll.
- **Page errors:** none.

## Validation (Q1–Q3 Enquiries)
`node scripts/e2e-enquiries.cjs <outdir>` (production build, test data cleaned before and after). It covers:
- **Q1 from the Passport:** the visitor reaches the form from "Send an enquiry" and from the product "Enquire" link (the product is pre-selected).
- **Validation:** an error summary, errors under each field, and typed values that survive the error.
- **Honeypot:** a bot submission gets the "sent" page but nothing is stored.
- **Sending:** the reference `ENQ-YYYY-NNNNNN` and the email to the member. Only a keyed hash of the network address is stored.
- **Rate limit:** 5 an hour from one address; the 6th is refused with the wait time.
- **Q2/Q3:** the New count and the detail with the sender's email. An empty reply is refused. A reply through BECCI emails the sender and the status becomes Responded.
- **Status changes:** close and reopen; spam is hidden from All, shown under Spam, and "Not spam" restores it (audited).
- **Own Passport:** the owner sees "This is your own Passport" instead of the form.
- **Phone width:** list, then detail, at 390, with no sideways scroll.
- **Isolation:** another member gets "not in your inbox".
- **Admin oversight:** metadata only, with no message and no sender email.
