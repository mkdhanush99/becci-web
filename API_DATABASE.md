# API_DATABASE
Single database (`prisma/schema.prisma`). Single auth: an httpOnly `becci_session` cookie (sha256-hashed session row) plus `becci_otp_mobile` (a 15-minute pending-OTP cookie).

## Key tables (registration scope)
| Table | Used for |
|---|---|
| `Member` | One row per registrant. `status` (`OTP_PENDING` → `SUBMITTED` → … → `ACTIVE`), `memberType`/`type` (`INDIVIDUAL`/`BUSINESS`), `tempNo` (→ `BDP-…` ID), `appRef`, `communityId`, `data` JSON: `{ reg: {…form, docs, consentRecord}, bdp: { roles[], primaryRole, aspirations[], aspirationsOther, profiles: { [role]: {…fields, done[], updatedAt} } } }` |
| `Otp` | HMAC-hashed codes, `expiresAt` (10 min), `attempts` |
| `Session` | Device sessions (revocable) |
| `Document` | Private uploads (`kind`: `aadhaar`, `community_certificate`, `business_authorisation`, …). `memberId` is null until the OTP succeeds |
| `Community` | Master list (TG/AP, central/state classification, aliases, reference) |
| `RecoveryRequest` | **New.** A5 account recovery requests for officer review |
| `DataRequest` | **New.** Deactivate/delete requests (T4), reviewed by BECCI |
| `Passport` | **New.** One per member: `slug` (unique, `{first-last}-{6 random}`), `status` live\|hidden, `audience` public\|members, `linkVersion`, `config` JSON `{leadWith, order[], off[]}`, `lastPdfAt`, `pdfPages` |
| `Business` | **New.** `memberId`, `name`, `primary`, `visibility` public\|members, `archivedAt`, `data` JSON: kind, brand, website/email/phone/contact + `{field}Vis`, established, teamSize, logoDoc, coverDoc, categories[] (`Group › Item`), suggested, constitution, shortDesc, fullDesc, `regs: {[key]: {ct (AES-GCM), masked, vis, at}}` |
| `CatalogueItem` | **New.** `businessId`, `kind` product\|service, `name`, `groupName`, `position`, `visibility`, `featured`, `data` JSON: sku, unit, minOrder, availability, seasonal, photos[] (doc ids), category, shortDesc, duration, serviceArea, `price {mode, amount\|from,to}`, priceVis, enquiry |
| `AuditLog`, `Notification` | Audit trail, in-app notifications |

## Server actions (`src/app/register/actions.ts`)
| Action | Input | Result |
|---|---|---|
| `validateRegistration(v, step)` | form values, step 1/2/3/"all" | `FieldErrors` map |
| `submitRegistration(v)` | all values + consents | errors, or saves `Member` (OTP_PENDING), sends OTP, → `/verify-otp` (or `/register/already-registered`) |
| `verifyCode(state, fd)` | `code` | `{kind: wrong\|expired\|limit\|info, message}`, or on success: tempNo/appRef, docs linked, status SUBMITTED, session → `/register/complete` (sign-in → `/dashboard`, admin → `/admin`) |
| `resendCode()` | – | info or limit (same reply whether or not the number is registered) |
| `signIn(prev, fd)` | `mobile` | → `/verify-otp?mode=signin` (no account enumeration) |
| `requestRecovery(prev, fd)` | regId?, name, oldMobile, newMobile, email? | `{ok}` or errors. Max 3 per IP per day. Audited |
| `saveRoles(roles, primary)` | role keys | → `/onboarding/aspirations` |
| `saveAspirations(fd)` | `aspiration[]`, `other` | → `/onboarding/{primaryRole}` |
| `saveProfileStep(role, step, values, draft?)` (`src/app/onboarding/[role]/actions.ts`) | schema fields | merges into `Member.data.bdp.profiles[role]` (+ `done[]`, `updatedAt`); draft = autosave without validation; returns next URL (next step → next role → `/businesses/new` if business role → `/dashboard`) |

## REST routes in use
`POST /api/upload` (multipart `file`, `kind` → `{id}`; anonymous uploads limited to 10 per hour per IP) · `GET /api/communities?state=TG|AP&q=` (≥3 chars) · `GET /api/doc` (authorised document view).
Versioned `/api/v1/*` for the mobile apps is planned for Phase 3/4 and will reuse these server functions.

## Account actions (`src/app/(member)/settings/actions.ts`)
`startMobileChange` (OTP to the NEW number, pending number in the httpOnly `becci_mobile_change` cookie) · `confirmMobileChange` (re-checks uniqueness, updates, audits, notifies) · `updateEmail` · `revokeSessions(id | "others")` · `updateCommunication` (consent record updated) · `requestDataAction` (one open request at a time). `GET /settings/download` → JSON export of the member's own records (no file contents, no admin notes; audited).

## Passport (M11 back-end)
Types: `src/lib/passport-types.ts` (= brief §5, unchanged). Privacy filter: `src/lib/passport-filter.ts` (pure; `sourceOf` copies only allowed fields from `Member`). Service: `src/lib/passport.ts` (server-only).
| Function / route | Returns |
|---|---|
| `getPassportView(slug, {preview?})` | `PassportLookup` = `{kind:"view", view, owner}` \| `{kind:"members-only"}` \| `{kind:"not-available"}`. Audience from the session (registered member → `member`, else `public`). `preview` only for the owner |
| `getPassportHub()` / `getPassportConfig()` | `PassportHub` / `PassportConfig` for the signed-in member (creates the Passport on first call) |
| Server actions `src/lib/passport-actions.ts` | `savePassportConfig(config)`, `regeneratePassportLink()` (new slug; old link + QR → not available), `setPassportStatus(live\|hidden)`, `setPassportAudience(public\|members)`, `previewPassport(public\|member)`. All audited |
| `GET /api/passport/{slug}` | Same filtered view as JSON. 200 / 403 members-only / 404 |
| `GET` / `POST /api/passport/me` | Hub + config / `{action: config\|regenerate\|status\|audience}` (same-origin only) |
| `GET /api/passport/qr[?format=png]` | Owner's QR (SVG or 1024 px PNG) encoding only the Passport URL |
Visibility defaults: services, skills ("offer"), education, place (district, state) → public. "Looking for", experience, employer, brand name → members. Free-text answers → private unless the member chose otherwise (`{field}Vis`). Salary, DOB, gender, parent, community, Aadhaar, documents, address lines, mobile, email → never read.

## Business builder (`src/app/(member)/businesses/actions.ts`)
All owner-checked and audited. `createBusiness` (G1; first is primary; max 10 active) · `saveIdentity` (G2) · `saveCategories` (≤3 from TAXONOMY) / `suggestCategory` · `saveConstitution` · `saveRegistration(id, key, number, vis)` (format check → encrypted; returns masked) / `setRegistrationVis` / `removeRegistration` / `finishRegistrations` · `saveDescription` (160 / 1500) · `makePrimary` · `setBusinessVisibility` · `archiveBusiness` / `restoreBusiness`. Validation errors return `{errors, values}` so typed input survives the post-action form reset.
Reads: `src/lib/business-server.ts` (`ownBusiness`, `listBusinesses`, `primaryBusiness`, `encryptField`/`decryptField`). Passport: `businessSourceOf()` in `passport-filter.ts` feeds `enterprise`, `about` (short + full description), `presence` (website) and the business headline, gated by business visibility and each field's visibility.

## Catalogue (`src/app/(member)/businesses/[id]/catalogue/actions.ts`)
Owner-checked via the business; audited. `saveProduct` (drawer; returns `{errors, values}` or `{ok}`) · `saveService` · `toggleFeatured` · `setItemVisibility` · `moveItem(±1)` · `deleteItem` · `saveCatalogueOrder(groups, order)` (H4). `GET /api/media/{docId}` — owner-only image preview (logo, cover, catalogue photos). Domain: `src/lib/catalogue.ts` (pricing modes, `priceText`, availability). Passport: `businessSourceOf(b, items)` feeds `catalogue` and business `services`.

## Digital presence and networking
`src/app/(member)/presence/actions.ts`: `saveLink`, `setLinkVisibility`, `removeLink`, `setBusinessWebsiteVisibility`. `src/app/(member)/networking/actions.ts`: `saveOfferSeek`, `saveAvailability`, `saveScope`. Data: `Member.data.bdp.presence: StoredLink[]`, `bdp.networking: Networking` (`src/lib/presence.ts`); helper `src/lib/member-data.ts` (`readBdp`, `updateBdp`). Passport: `presence` and `networking` sections in `passport-filter.ts`.
## Hours & locations (`src/app/(member)/businesses/[id]/{hours,locations}`)
Stored on `Business.data` (`hours`, `locations[]`, `serviceArea`; `src/lib/business.ts`). Actions in `src/app/(member)/businesses/actions.ts` (`saveHours`, `saveLocation`, `removeLocation`, `saveServiceArea`), all owner-checked and audited. `cleanLocation` forces any location matching the member's registered home address to `kind: "home"` and strips street, area, city and PIN. `passport-filter.ts` feeds `hours`, `locations` and `enterprise.serves` capped by `business.visibility`.
## BECCI Opportunity Engine (`src/app/(member)/opportunities`, `src/app/admin/opportunities`)
Uses existing `Scheme` (56 real seeded schemes matched via `src/lib/match.ts`) and `Post` (`kind: "OPPORTUNITY"` for tenders, funding and training) models — no schema changes. Member bookmarks (`savedOpportunities`) and application activity (`opportunityActivity`) are stored in `Member.data.bdp` and audited via `toggleSavedOpportunity` and `markOpportunityApplied`. Admin routes (`/admin/opportunities`, `/admin/opportunities/[id]`) are guarded by `requireAdmin()` and audited.
## Startup, Innovation & Manufacturing Hub (`src/app/(member)/innovation-hub`)
Modular Phase 3 foundation using existing `Business` (for live member enterprise showcases) and `Member.data.bdp` (`programmeApplications`, `mentorshipRequests`) + `Notification` and `AuditLog` — no schema changes. Illustrative programmes, mentors, investors and sample showcases are clearly labelled `[Sample]`.
## Marketplace & B2B Commerce (`src/app/(member)/marketplace`, `src/app/admin/marketplace`)
Consumes existing `CatalogueItem`, `Business`, `Passport`, `Member` (for district/state and `savedMarketItems`/`savedSuppliers`), `Listing`/`ListingReply` (for `ENQUIRY` and `RFQ` workflows + quotation comparison), `Post` (`kind: "MARKET_MOD"` for reported/hidden catalogue items), `Notification`, and `AuditLog` — zero schema changes. No payments, escrow, commissions, or shipping integrations are included.
## Business Networking & Community (`src/app/(member)/networking`)
Uses existing `Member`, `Business`, `Passport`, `ContactRequest`, `Listing`/`ListingReply`, `Referral`, `Post` (`kind: "COMMUNITY:<groupId>"`) and `Notification` models — no schema changes. `src/lib/networking.ts` projects directory-safe member profiles on the server (no Aadhaar, DOB, community, street/PIN, salary or PAN). Actions in `src/app/(member)/networking/actions.ts` (`sendConnectionRequest`, `respondConnection`, `toggleCommunity`, `postDiscussion`, `createCollaboration`, `replyCollaboration`, `sendReferral`, `advanceReferral`) are rate-limited, authenticated and audited.
## Mobile Experience & PWA (`src/app/manifest.ts`, `public/sw.js`, `src/components/PwaManager.tsx`)
PWA manifest (`display: "standalone"`, `theme_color: "#081A30"`, `background_color: "#F7F5EF"`), privacy-safe service worker (caches only `/offline`, brand icons and `/_next/static/*`; never caches `/api/*`, `/dashboard`, `/businesses`, `/p/*`, `/admin` or private documents), `UploadTile` XHR progress + camera capture + local preview, `ShareButton` (Web Share API + clipboard fallback), Notification Centre categories (`/notifications?cat=...`), and `savePushPrefs` on `Member.data.bdp.pushPrefs`.
## Admin: delete member account (`src/app/admin/(console)/members/[id]/delete`)
- `deleteMember(prev, fd)` server action: `requireAdmin("members.delete")` (Super admin only). Fields `id`, `confirm` (must equal the member's 10-digit mobile), `reason` (≥5 chars). Refuses admin accounts and the caller's own account.
- `deleteMemberCompletely(memberId)` in `src/lib/member-delete.ts`: `VACUUM INTO` backup → one interactive transaction with `PRAGMA defer_foreign_keys = ON`: delete `Member`, rows whose member-reference columns (memberId, ownerId, fromId, toId, …) equal the ID, `Otp` rows for the mobile, `EmailLog` rows naming the ID, then delete rows reported by `PRAGMA foreign_key_check` until none remain. `AuditLog` is never touched. Document files moved into the backup folder.
- Audit: `member:delete` with target = member ID and reason (plus rows removed). Redirects to `/admin/members?done=deleted`.

## Admin: edit member details (`src/app/admin/(console)/members/[id]/edit`)
`saveMemberEdits` (server action) — permission `members.edit` (Super admin, Membership officer). Edits, in one transaction: `Member` columns (`name`, `mobile`, `email`, `dob`, `memberType`/`type`, `profession`, `communityId`), `Member.data.reg` (name parts, relation name, gender, alternate mobile, address, community), `Member.data.bdp.profiles[role]` (role-profile answers; visibility choices are not editable) and `Business` basics (`name`, `data.brand|established|teamSize|website|email|phone|contact|shortDesc|fullDesc`). Field list, validation and diff: `src/lib/member-edit.ts` (pure). A reason (5+ chars) is required; a listed community must exist for its state; a new mobile must be unused. Audit: `member:edit` with the changed field **labels** and the reason (never values), plus `member:edit_mobile` when the sign-in number changes. The member gets a notification listing what changed.

## 2026-12-12 changes
- `MembershipCertificate.businessDetails String @default("")` (additive; applied by `prisma db push` at build).
- `register` / `saveRoles`: `professions` error `HOMEMAKER_ONLY` when Homemaker is combined with another role.
- `saveInvoice`: when the seller has no valid GSTIN, GST rate is forced to 0, HSN and place of supply are not required, reverse charge is off. `InvoiceView.gst` tells the views and PDF which layout to use.
- `loadMemberOpportunities` reads only `Post` OPPORTUNITY rows (not `Scheme`).
- `AppSetting` key `visibility` = `{"off": string[]}` (feature routes like `/messages`, `onb:presence|verify|profile|aspirations`, `ps:<role>.<page>`, `pf:<role>.<page>.<question>`). Server actions `setVisible(keys, on)` / `showEverything()` in `src/app/admin/(console)/configuration/actions.ts`, `requireAdmin("config")`, audit `config:visibility`.

## Quotations
- Invoice: `kind` adds "quote"; `quoteStatus` ("" | accepted | declined), `convertedId` (invoice made from it), `fromQuoteId` (on the invoice); index (memberId, kind).
- InvoiceProfile: `quotePrefix` (default "QT"). InvoiceCounter fy key `QT:<fy>`.
- Server actions: `saveInvoiceAction(..., kind)`, `setQuoteStatusAction`, `convertQuoteAction`; `emailInvoiceAction` handles quotes. Audit: quote.send, quote.accepted, quote.declined, quote.reopen, quote.convert, quote.email.
- Route: GET `/quotes/[id]/pdf` (owner only).
