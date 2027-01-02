# BECCI — Signature business growth features: architecture and plan (Phase 1)

Branch: `claude/business-growth-features`. It starts from `claude/member-portal-ux` at `3d1e08c`, which includes the Phase A–E commits `02e2faa`, `9bd37a4`, `7b951a1`, `5088a56` and `a6f6927`. All five were verified as ancestors of HEAD, and the working tree was clean.

## 1. What exists today (audit)

| Area | Route(s) | Data | Notes |
|---|---|---|---|
| Opportunity Engine | `/opportunities`, `/admin/opportunities` | `Scheme`, `Post` (admin-posted tender/funding/training items), `SAMPLE_OPPORTUNITIES` (labelled samples shown when no admin posts exist) | Programme opportunities published by BECCI. Not member-to-member. |
| Requirements exchange | `/requirements` | `Listing` kind BUY/RFQ, meta in `Post` (REQ_META), `ListingReply` | Lightweight board: free-text replies, a 4-value status, no closing date, documents or event history. |
| Partnerships | `/partnerships` | `Listing` kind PARTNERSHIP, meta in `Post`, partner requests | Lightweight board. |
| Marketplace | `/marketplace` | `Business`, `CatalogueItem`, `Listing` RFQ/ENQUIRY | Product catalogue and RFQs. Has rate limits (10 RFQs and 15 enquiries a day). |
| Referrals / Growth Tracker | `/referrals`, `/growth-tracker`, `/admin/referrals` | `Referral` (estValue, confirmedValue, verified) | Existing referral value tracking with admin verification. |
| Business enquiries | `/enquiries` | `PassportEnquiry` | Enquiries received through the Passport. |
| Messages | `/messages` | `Conversation`/`Message`, `dm.openWith` | In-platform messaging with block and report. |
| Moderation | `/admin/moderation` | `ModerationCase` | One queue across listings, gallery, catalogue and links. |
| Chapters | `/chapters` | `Chapter`, `ChapterMember` (home chapter) | Used for the "by chapter" reporting. |
| Uploads | `saveUpload` | `Document` | Files are stored outside `/public`, with magic-byte checks, PDF/JPG/PNG only, 5 MB. |
| Admin access | `requireAdmin`, `admin-roles.ts`, `jurisdiction*.ts` | — | Capabilities: `moderation`, `operations`, and so on. State/district scope comes from Phase C. |

Access policy found:

- Member pages need a session (`requireMember`).
- The existing boards let any signed-in member post.
- `ACTIVE` status is used as the "verified seller" signal in Marketplace.

## 2. Overlaps and decisions

1. **Opportunity Exchange vs Requirements/Partnerships.** The exchange categories include supplier and buyer requirements and business partnerships, so they overlap with the two existing boards. Those boards are thin:
   - no lifecycle
   - no closing date
   - no review, clarification or suspension
   - no documents
   - no event history

   Extending `Listing` would mean rewriting three existing features that store their metadata in `Post` rows. **Decision:**
   - Build one structured `Opportunity` model as the moderated home for member opportunities.
   - Keep `/requirements` and `/partnerships` working, with no data moved or removed.
   - Each board gets a pointer to the Exchange.
   - Retiring the boards later is a BECCI decision (listed in the report).
2. **Opportunity Engine** (`/opportunities`) stays as BECCI's programme and scheme feed. The Exchange uses `/exchange` (member) and `/admin/exchange` (admin), because `/opportunities` and `/admin/opportunities` are already taken.
3. **Referral value vs Impact Ledger.** `Referral.confirmedValue` remains the Growth Tracker's figure.
   - An outcome may link to a referral.
   - The ledger reports only ledger outcomes, and never adds the referral's own value on top, so nothing is counted twice.
   - "Referrals converted" on the member ledger is read from `Referral` (the existing statuses) and labelled with that source.
4. **Messaging.** "Contact the owner" reuses `dm.openWith`, which carries the existing block and report rules. It does not create a second chat system.
5. **Moderation.** The new items have their own queues, because each has its own lifecycle and history. Admin actions are audited in `AuditLog`, as everywhere else.
6. **Sample opportunities.** The existing `SAMPLE_OPPORTUNITIES` fallback in the Opportunity Engine shows labelled sample items when no admin posts exist. This is outside this phase's scope and is recorded as a finding for BECCI.

## 3. Data model (additive only)

All of the following are new tables. No existing column changes.

```
Opportunity          id, ref OPP-YYYY-NNNNNN (unique), ownerId, businessId?, title, category, description,
                     organisation, state, district, location, industry, capability, estimate?, eligibility,
                     closesOn (YYYY-MM-DD), contactPref, visibility (members|active), source (member|external),
                     sourceUrl, officialVerified + verifiedNote/By/At, status, statusNote, version,
                     submittedAt, publishedAt, closedAt, createdAt, updatedAt
                     status: draft → submitted → under_review → published → responses → closed | expired | withdrawn
                             (+ info_required, rejected, suspended by moderators)
OpportunityEvent     opportunityId, actorId, from, to, note, at             (history)
OpportunityResponse  opportunityId, memberId, kind (interest|proposal), capability, message, quantity, timeline,
                     status (sent|shortlisted|declined|withdrawn), ownerNote  — @@unique(opportunityId, memberId)
OpportunitySave      memberId, opportunityId — @@unique

Consortium           id, ref CON-YYYY-NNNNNN, leadId, name, purpose, opportunityId? (→ Opportunity), capabilities (JSON),
                     coverage, timeline, visibility (open|invite), status, statusNote, version, createdAt, updatedAt
                     status: draft → open → forming → formed → completed | cancelled (+ suspended by moderators)
ConsortiumMember     consortiumId, memberId, businessId?, role, responsibility,
                     status (invited|requested|accepted|declined|left|removed), invitedBy, message, decidedAt
                     — @@unique(consortiumId, memberId)
ConsortiumEvent      consortiumId, actorId, action, note, at

GrowthDocument       scope (opportunity|consortium|outcome), scopeId, documentId (→ Document), uploadedBy,
                     consentAt, createdAt   — one access-checked download route for all three features

BusinessOutcome      id, ref OUT-YYYY-NNNNNN, memberId, type, title, details, outcomeDate, value?, jobs?, customers?,
                     counterparty, source (direct|referral|enquiry|opportunity|consortium), status,
                     verifiedValue?, reviewerId, reviewNote, state/district/industry/chapterId (snapshot at submission),
                     submittedAt, decidedAt, createdAt, updatedAt
                     status: draft → submitted → under_review → verified | rejected | info_required
OutcomeLink          outcomeId, kind, ref, claimKey? @unique — claimKey makes a referral/enquiry/consortium/opportunity
                     transaction claimable once per outcome type (released when an outcome is rejected)
OutcomeEvent         outcomeId, actorId, from, to, note, at
```

Shared identifiers:

- A consortium can reference an `Opportunity`.
- An outcome links to referral, enquiry, opportunity and/or consortium records through `OutcomeLink`.
- Each outcome counts once, whatever it links to.

Duplicate rules enforced by `claimKey`:

| Link | Claim key | Effect |
|---|---|---|
| Referral | `referral:<id>:<type>` | Any member can claim it only once per type |
| Enquiry | `enquiry:<id>:<type>` | Once per type |
| Consortium | `consortium:<id>:<type>` | One record per consortium and type. The lead or a participant records it, and other participants can't record it again. |
| Opportunity | `opportunity:<id>:<member>:<type>` | Two suppliers can each win separate orders from the same buyer requirement |

## 4. Access

- **Policy module.** `src/lib/growth-policy.ts` holds this as one isolated setting:
  - Browsing needs a signed-in member.
  - Publishing, responding, creating or joining consortiums, and recording outcomes need an `ACTIVE` membership.
  - This mirrors the Marketplace "active = verified member" signal and is the conservative default.
  - BECCI can relax it (see the report).
- **Every write** is a server action with:
  - session and active check
  - ownership check
  - state-machine check, with optimistic `updateMany` on `version`/status
  - rate limit
  - audit or event row
- **Admin areas:**
  - `/admin/exchange` and `/admin/consortiums`: `moderation` capability (Super admin and Moderator act; Auditor views). National only.
  - `/admin/business-impact`: `operations` capability, scoped by Phase C jurisdiction (state/district admins see and verify only members in scope).
  - A reviewer can never verify their own outcome, or one where they are a party (the counterparty or a consortium participant).
- **Documents.** `/api/growth-doc/[id]`:
  - Opportunity documents: members who can view the opportunity.
  - Consortium documents: accepted participants only, uploaded with an explicit sharing-consent tick.
  - Outcome evidence: the owner, plus operations admins in scope.
  - Moderators can open opportunity and consortium documents.
  - Every admin opening is audited.
- **Contact details** are never shown. Members contact each other through platform responses and Messages.

## 5. Routes

| Member | Admin |
|---|---|
| `/exchange` (Discover · Saved · My opportunities · My responses), `/exchange/new`, `/exchange/[id]`, `/exchange/[id]/edit` | `/admin/exchange`, `/admin/exchange/[id]`, `/admin/exchange/export` |
| `/consortiums` (Open · Mine · Invitations), `/consortiums/new`, `/consortiums/[id]` | `/admin/consortiums`, `/admin/consortiums/[id]` |
| `/impact` (ledger), `/impact/new`, `/impact/[id]` | `/admin/business-impact` (report + queue), `/admin/business-impact/[id]`, `/admin/business-impact/export` |

Navigation: the member sidebar "Grow your business" group gains Opportunity Exchange and Consortiums, and "BECCI identity" gains Impact Ledger. The admin "Programmes" group gains Opportunity Exchange, Consortiums and Business impact.

## 6. Phases

1. This plan.
2. Opportunity Exchange.
3. Consortium Builder.
4. Business Impact Ledger.
5. Cross-feature journey e2e.
6. Readiness: security review, viewport sweep (1440, 1280, 1024, 768, 390, 360), regression suites, report.

Each phase is committed separately. Expiry is computed when records are read (no always-running worker), and the existing daily cron job marks expired opportunities.
