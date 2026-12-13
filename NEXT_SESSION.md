# NEXT_SESSION

> **Latest (2026-12-12, same branch):** System configuration (2026-12-12): `/admin/configuration`, capability `config` (Super admin acts, Auditor views). Eye toggles switch off member portal features (menu, Create menu, search, page closed via each section's `layout.tsx` → `FeatureGate`), onboarding steps (skipped, removed from the rail and the journey), and each role's profile pages/questions (`visibleSchema`). Stored in `AppSetting` key `visibility` as `{off: [...]}`; audit `config:visibility`. Code: `src/lib/visibility.ts`, `src/lib/visibility-server.ts`.
>
> **Also 2026-12-12:** Slack to-dos (2026-12-12): no required fields in role profiles; "How you learned", skills chips (non-student) and homemaker "How ready do you feel?" removed; "Pick any that apply"; Homemaker can only be chosen on its own (`exclusiveToggle`/`HOMEMAKER_ONLY` in `src/lib/bdp.ts`, checked on the server); /opportunities no longer repeats schemes (schemes live in /discover?tab=schemes); certificate shows business name, role (Proprietor/Partner/Director…) and business details (`MembershipCertificate.businessDetails`); invoices default to no GST: without a valid GSTIN the editor, sheet and PDF become a simple "BILL" with no GST columns, HSN, place of supply or tax summary (`sellerHasGst`).
>
> **Earlier (2026-12-12, branch `claude/admin-member-edit-live`, built on `claude/mobile-ux` which is what production runs):** Admin "Delete account" on the member record (`/admin/members/[id]/delete`, `members.delete`, Super admin only): type the member's mobile + reason; backup first; everything linked removed; mobile can register again. See `src/lib/member-delete.ts`.
>
> **Earlier (2026-12-12):** Admin "Edit details" on the member record (`/admin/members/[id]/edit`): identity, contact (incl. sign-in mobile), address, registration type and profession, community, role-profile answers, business basics. Permission `members.edit` (Super admin, Membership officer), reason required, audited (field names only), member notified. Not merged or deployed. Test: sign in as a Super admin, open a member, Edit details, change a field, save with a reason; check the Audit tab and the member's notifications.
> **Handover to Antigravity:** read `docs/ANTIGRAVITY_MASTER_HANDOFF.md` first. It is the authoritative state, roadmap and queue.
_Updated: 2026-12-01 · branch `claude/sleepy-sagan-ns1ovd`_

## Completed
- Design system; M01–M04 (registration, OTP, roles, role profiles).
- Member shell + T1 dashboard.
- T2 profile completion, T3 notifications, T4 settings (mobile change via OTP, email, devices, communication, data export, deactivate/delete request), R0 verification.
- All have browser tests at 1440 and 390 px.
- M11 Passport back-end: `src/lib/passport-types.ts`, `passport-filter.ts`, `passport.ts`, `passport-actions.ts`, `/api/passport/{slug|me|qr}`, `Passport` table. 10 filter unit tests + HTTP e2e pass.
- M06 Business builder G0–G6 (`/businesses/**`, `Business` table, `src/lib/business*.ts`), feeding the Passport. `scripts/e2e-business.cjs` passes.
- M07 Catalogue H1–H4 (`/businesses/[id]/catalogue/**`, `CatalogueItem` table, `src/lib/catalogue.ts`), feeding Passport `catalogue` + `services`. `scripts/e2e-catalogue.cjs` passes.
- L1/L2 Gallery + I1 Documents (`/businesses/[id]/gallery/**`, `/documents`), `scripts/e2e-gallery.cjs`.
- P1–P3 Privacy centre (`/settings/privacy/**`), `scripts/e2e-privacy.cjs`.
- M1 Credentials (`/profile/credentials`), Passport `credentials`.
- N1 Digital presence + O1–O4 Networking (`/presence`, `/networking/**`), feeding Passport `presence`/`networking`. `scripts/e2e-presence.cjs` passes.
- J1 Operating hours + K1/K2 Locations and service area (`/businesses/[id]/{hours,locations}`), feeding Passport `hours` + `locations` (home address never emitted). `scripts/e2e-hours-locations.cjs` and 21/21 filter unit tests pass.
- `docs/modules/CODEX_PASSPORT_PROMPT.md` (paste-ready prompt for the Passport UI package).
- Team workflow: `docs/modules/MODULE_QUEUE.md`, `docs/modules/PASSPORT_BRIEF.md` (issued to ChatGPT/Astra), `docs/EXTERNAL_DESIGN_PACKAGES.md`.

## In progress
- Nothing half-written.
- The external Passport presentation package is awaited (see the queue). Do not build a competing Passport UI. When it arrives, follow the adoption checklist in `MODULE_QUEUE.md`.

## Files and modules involved
- `src/app/(member)/{dashboard,notifications,verification,profile/completion,settings/**}`, `src/lib/member-view.ts` (completion sections), `src/design/ui.tsx` (`MemberPage`, `GroupList`), `src/design/shell.tsx` (`NAV` ready flags, `SECTION_OF`), `prisma/schema.prisma` (`DataRequest`), `src/app/(member)/businesses/[id]/{hours,locations}/**`.

## Unfinished
- Nav items still "Soon": My profile, Digital presence, Networking, Passport, Privacy, Enquiries.
- Figma page 08 still to build: L1/L2 gallery and album, I1 documents and rate cards, M1 credentials.
- No admin queues yet for `RecoveryRequest` and `DataRequest`.

## Known errors / blockers
- After `prisma db push`, **restart `next dev`**. Otherwise the server keeps the old Prisma client (e.g. `db.dataRequest` is undefined).
- Figma asset downloads need host `www.figma.com` (the `becci-web-figma` environment allows it).
- Open client decisions: `DECISIONS.md`.

## Precise next task
**J1 operating hours + K1/K2 locations and service area** (Figma page 08: 12:711 / 37:3155, 37:1981 / 12:1322). Store on `Business.data`; feed Passport `hours` and `locations` (never a residential address). Then L1/L2 gallery, I1 documents, M1 credentials. Then admin queues for `RecoveryRequest` / `DataRequest`.
When the Codex Passport package lands: adopt it (MODULE_QUEUE row 1), add PDF rendering, mark Passport nav ready.

## Tests to run
```bash
npx tsc --noEmit && npx eslint src --quiet
# dev server: set -a; . ./.env; set +a; npx next dev   (port 3000)
node scripts/e2e-registration.cjs /tmp && node scripts/e2e-onboarding.cjs /tmp
set -a; . ./.env; set +a; node scripts/seed-e2e-new-registrant.cjs
node scripts/e2e-dashboard.cjs /tmp && node scripts/e2e-account.cjs /tmp && node scripts/e2e-passport.cjs && node scripts/e2e-business.cjs /tmp && node scripts/e2e-catalogue.cjs /tmp && node scripts/e2e-presence.cjs /tmp && node scripts/e2e-privacy.cjs /tmp && node scripts/e2e-gallery.cjs /tmp
npm run test:passport   # privacy filter unit tests (no server needed)
```
(Repeated sign-ins hit the 5-per-hour OTP limit: the business test clears OTP rows for its two test numbers; for others delete `Otp` rows for 9876500011/13 in the dev DB. The registration test registers 9876500011/12. On a reused DB, delete those members first.)

## Quotations: built, uncommitted
Awaiting approval to commit to `claude/admin-member-edit-live` and deploy to member.becci.in (schema additive: Invoice.quoteStatus/convertedId/fromQuoteId, InvoiceProfile.quotePrefix).
