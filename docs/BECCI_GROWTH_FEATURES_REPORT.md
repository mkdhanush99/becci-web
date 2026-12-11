# BECCI — Signature business growth features: implementation report

Status: **built and tested on a feature branch. Not deployed.** Production, `becci.in`, DNS, environment variables and the hosting configuration were not touched.

## 1. Repository and branch

- Repository: `mkdhanush99/becci-web`
- Branch: `claude/business-growth-features`, created from `claude/member-portal-ux` at `3d1e08c`
- The Phase A–E commits (`02e2faa`, `9bd37a4`, `7b951a1`, `5088a56`, `a6f6927`) and the reports commit `3d1e08c` are ancestors of this branch. Nothing was rebased, reset or force-pushed.

## 2. Architecture findings (summary)

The full audit is in `docs/BECCI_GROWTH_FEATURES_ARCHITECTURE.md`. In short:

- `/requirements` and `/partnerships` are thin boards: free-text replies, no lifecycle, no review, no closing date, no documents. They are kept unchanged. The structured Exchange is a new model.
- `/opportunities` (Opportunity Engine) is BECCI's own programme and scheme feed. It keeps its route; the Exchange lives at `/exchange`.
- `Referral.confirmedValue` (Growth Tracker) stays separate. The ledger can link a referral but never adds its value.
- Messaging, uploads, notifications, moderation cases, audit, jurisdiction and reference counters already existed and are reused.

## 3. Functionality reused

| Existing piece | Used for |
|---|---|
| `requireMember`, `requireAdmin(cap, mode, { scoped })`, `admin-roles` capabilities | Every page and action |
| Phase C jurisdiction (`scopedMemberIds`, `memberInScope`, `assertMemberInScope`, `scopeError`) | Ledger queue, review, report, CSV and evidence for state/district admins |
| `saveUpload` (PDF/JPG/PNG, magic bytes, 5 MB, outside `/public`) and `Document` | Opportunity, consortium and outcome documents |
| `ModerationCase` | Member reports on opportunities and consortiums |
| `AuditLog` via `audit()` | Every admin decision, admin document opening and CSV export |
| `Notification` via `notify()` | Owners, responders, invitees, participants, outcome owners |
| Messages (`/messages?to=`, existing block/report rules) | Contact after shortlisting; consortium participants |
| `Counter` via `nextNumber` | References `OPP-`, `CON-`, `OUT-YYYY-NNNNNN` |
| `Business` records | Member-business search for consortium invitations; the business a participant joins with |
| `Referral`, `PassportEnquiry`, `ChapterMember` (home chapter), member state/district/sector | Ledger sources and report breakdowns |
| Design system (`PageHead`, `Section`, `Facts`, `KpiRow`, `Table`, `QueueTabs`, `TrustNote` …) | All screens |
| Cron framework (`cronRoute`, `CRON_SECRET`, `JOBS`) | Daily expiry of Exchange opportunities |

## 4. New tables and migrations

Additive only (`prisma db push`); no existing column was changed or removed.

| Model | Purpose |
|---|---|
| `Opportunity` | Exchange item: 11 categories, all requested fields, source (member/external + URL), official verification (by whom, when, how), status, version |
| `OpportunityEvent` | Full status and moderation history |
| `OpportunityResponse` | Interest or structured proposal; one per member per opportunity; owner decision and note |
| `OpportunitySave` | Saved opportunities |
| `GrowthDocument` | Documents of all three features, with scope, uploader and consent time |
| `Consortium` | Proposal, optional `opportunityId`, capabilities, coverage, timeline, visibility, status, version |
| `ConsortiumMember` | Invitation/request/participation, business, role, responsibility, no-commitment acknowledgement time |
| `ConsortiumEvent` | History |
| `BusinessOutcome` | Self-reported figures and the reviewer's verified figures kept in separate columns; location/sector/chapter snapshot |
| `OutcomeLink` | What the outcome came from; unique `claimKey` (`kind:id:type`), cleared when rejected or withdrawn |
| `OutcomeEvent` | History |

Migration review: every new column has a default or is nullable; no data backfill is needed; indexes cover the list and report queries.

## 5. Routes

Member: `/exchange` (Discover, Saved, My opportunities, My responses), `/exchange/new`, `/exchange/[id]`, `/exchange/[id]/edit`; `/consortiums` (Open proposals, My consortiums, Invitations), `/consortiums/new`, `/consortiums/[id]`, `/consortiums/[id]/edit`; `/impact`, `/impact/new`, `/impact/[id]`, `/impact/[id]/edit`.

Admin: `/admin/exchange`, `/admin/exchange/[id]`, `/admin/exchange/export`; `/admin/consortiums`, `/admin/consortiums/[id]`; `/admin/business-impact` (report and verification queue), `/admin/business-impact/[id]`, `/admin/business-impact/export`.

Other: `/api/growth-doc/[id]` (access-checked documents), `/api/cron/growth` (daily expiry, `CRON_SECRET`).

Navigation: member sidebar gains Opportunity Exchange and Consortiums (Grow your business) and Impact Ledger (BECCI identity); admin Programmes gains Opportunity Exchange, Consortiums (Moderate content) and Business impact (Membership operations).

## 6. Member workflows

- **Exchange.** Create (draft or submit for review) with validation that keeps typed values, documents with sharing consent, no phone numbers or emails in text, closing date within a year → BECCI review → published. Clarification requests are answered by editing and resubmitting. Discover with category, state, industry and text filters; save; express interest or send a structured proposal (an interest can be upgraded); withdraw a response. Owners shortlist or decline with a note, message shortlisted members, close or withdraw (confirmation dialog). Items past their closing date are hidden at once and expired by the daily job. Each item shows whether it is member-submitted, externally sourced or officially verified.
- **Consortium.** Propose from scratch or from an Exchange opportunity; the no-commitment acknowledgement is required. Search active members' businesses and invite with a proposed role; invitees accept (acknowledgement required, optional business) or decline; open proposals accept requests to join; the lead accepts or declines, assigns roles and responsibilities, removes participants, and moves the status (Draft → Open → Formation in progress → Formed → Completed / Cancelled; "Formed" needs another accepted participant). Participants share documents with consent, see history, message each other, leave, or report.
- **Ledger.** Record an outcome (type, title, details, date, value, jobs, new customers, other business) linked to a transaction the member took part in (won referral, answered enquiry, shortlisted Exchange response, formed or completed consortium) or as their own business. Save as a draft or submit with evidence files or a description of checkable evidence. Answer clarifications, withdraw. The dashboard shows verified value, awaiting verification (with the claimed amount labelled as not verified), outcomes recorded, referrals converted (from Referrals), partnerships formed and jobs created (verified).

## 7. Admin workflows

- **Exchange (Moderate content).** Queue tabs: to review, clarification asked, published, suspended, closed or expired, not published, reported. Approve/publish, ask for clarification, reject, suspend, reinstate (notes required where needed), mark officially verified with a recorded reference, view documents and responses, close reports, full history, CSV.
- **Consortiums (Moderate content).** Tabs: active, drafts, suspended, completed or cancelled, reported. View details, participants with their acknowledgement times, documents, history; suspend or reinstate with a note; close reports.
- **Business impact (Membership operations; state/district admins within jurisdiction).** Report with verified outcomes, verified value, verified jobs, awaiting verification, opportunity conversion and consortium outcomes; breakdowns by state, district, industry, chapter and outcome type. Verification queue; review with start review / verify (figures no higher than the claim, evidence note required) / ask for clarification / do not verify. CSV.

## 8. Security

- Every write is a server action that re-checks the session, active membership, ownership or role, status and version (optimistic updates prevent double decisions). Buttons are hidden as a convenience only.
- Visibility: unpublished opportunities, invitation-only and draft consortiums, and other members' outcomes answer 404. Active-only opportunities are hidden from members who are not active.
- Documents: one route; opportunity documents only with consent and only to members who can view the item; consortium documents only to accepted participants and only when shared with consent; outcome evidence only to the owner and to operations admins within jurisdiction. Moderators open opportunity and consortium documents; every admin opening is audited. Anything else is 404.
- Contact details are never displayed and are refused in free text; contact happens through responses and Messages after shortlisting.
- Duplicates: one response per member per opportunity; one participation row per member per consortium; one outcome per transaction and outcome type (unique claim key), including the opportunity response behind a consortium outcome.
- Self-approval: owners cannot moderate their own opportunity or consortium; reviewers cannot review their own outcome or one where they are a party (the counterparty or a consortium participant); members never verify their own outcomes.
- Rate limits per member per day: 5 opportunities, 20 responses, 10 reports, 3 consortiums, 30 invitations, 20 outcomes.
- Uploads: PDF/JPG/PNG only, magic-byte checked, 5 MB, stored outside `/public`, served with `no-store`, `nosniff` and a fixed file name.
- Audit: moderation decisions, official verification changes, report closures, consortium suspensions, outcome decisions, CSV exports and admin document openings.
- CSV exports contain no phone numbers or emails and neutralise spreadsheet formulas.
- Jurisdiction: outcome access outside a state/district admin's scope is recorded as `jurisdiction:denied` and answered as not found.

## 9. Test results (final build, `next build` + `next start`)

| Suite | Result |
|---|---|
| `npm run test:growth` (unit) | 15 / 15 |
| `test:passport`, `test:email`, `test:gst`, `test:jurisdiction`, `test:fee-waiver` (unit) | 26, 51, 10, 6, 4 — all pass |
| `scripts/e2e-exchange.cjs` (1440 and 390) | PASS |
| `scripts/e2e-consortium.cjs` (1440 and 390) | PASS |
| `scripts/e2e-impact.cjs` (1440 and 390) | PASS |
| `scripts/e2e-journey.cjs` (Opportunity → … → impact report) | PASS |
| `scripts/e2e-growth-sweep.cjs` (16 pages × 1440/1280/1024/768/390/360: no horizontal scroll, no serious/critical axe-core violations, no page errors) | PASS (96 page views) |
| Regression: registration, admin, membership, jurisdiction, community verification, state dashboard, fee waiver | All PASS |
| `tsc --noEmit`, eslint on new files | Clean |

Fixes made because of the sweep: filter pills could widen the page on 360 px phones (shared `FilterSelect` now shrinks); report tables on phones; alert body text contrast on tinted backgrounds (shared `Alert`); scrollable tables are now keyboard-focusable regions (shared `Table`).

## 10. Screenshots

`docs/growth-screenshots/`: Exchange (discover, form, owner view, admin queue), consortium (lead view, completed, mobile participant, admin list and detail), ledger (empty, form, member ledger desktop and mobile, verified outcome, admin queue, verified decision, report), and the journey (completed consortium, outcome with both links, impact report, mobile).

## 11. Limitations

- Ledger outcomes recorded as "my own business" have no linked transaction, so duplicate protection for them relies on the reviewer.
- An outcome links one primary transaction (plus the opportunity responses behind a consortium). Multi-source outcomes are not modelled.
- Reinstating a suspended consortium returns it to "Open for participants", whatever status it had before suspension.
- Report breakdowns use the member's location, sector and home chapter at submission.
- Opportunity conversion counts published opportunities with at least one verified outcome; it does not weigh value.
- Notifications are in-app only; no email or SMS was added for these features.
- The existing `/requirements` and `/partnerships` boards and the Opportunity Engine samples remain as before.

## 12. Decisions needing BECCI approval

1. **Who may act.** Publishing, responding, creating or joining consortiums and recording outcomes need an `ACTIVE` membership (browsing needs any signed-in member). Setting: `src/lib/growth-policy.ts`.
2. **Official verification.** What evidence lets BECCI mark an opportunity "Officially verified", and who may do it (today: Moderate content).
3. **Who verifies outcomes.** Today: Membership operations, including state and district admins within their jurisdiction.
4. **Publishing outcome figures.** Whether verified totals may appear publicly (they are shown only to the member and admins today).
5. **Retiring or merging** `/requirements` and `/partnerships` into the Exchange.
6. **Opportunity Engine samples.** Whether the labelled `SAMPLE_OPPORTUNITIES` shown when no admin posts exist should stay.
7. **Consortium disclaimer wording** (`NO_COMMITMENT` in `src/lib/consortium.ts`) — legal review recommended before launch.
8. **Daily limits** (section 8) and the 3-year window for recording outcomes.
9. **Scheduling the daily expiry job** (`/api/cron/growth`) on the host; it is not scheduled anywhere yet.

## 13. Commits

| Commit | Phase |
|---|---|
| `a1702f3` | Phase 1 — architecture audit and plan |
| `21e73cd` | Phase 2 — Opportunity Exchange |
| `d67183d` | Phase 3 — Consortium Builder |
| `d4c89cc` | Phase 4 — Business Impact Ledger |
| `a1f2c2e` | Phase 5 — cross-feature journey |
| (this commit) | Phase 6 — viewport/accessibility sweep, shared component fixes, report, screenshots |

## 14. Deployment

No deployment was made. No change was made to `becci.in`, DNS, Hostinger, environment variables or production data. All test data was created by the test suites on the local development database and removed by them; quick-login test accounts exist only in the local, gitignored `.env.local`, which was restored afterwards.
