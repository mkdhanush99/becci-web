# BECCI — Community verification workflow

## Four separate facts, never merged

| # | Fact | Where it is stored | Who sets it |
|---|---|---|---|
| 1 | **Declaration**: the community the member says they belong to | `Member.communityId`, `reg.communityId/communityName/communityOther`, `reg.communityDeclaration {declaredAt, basis: "self-declared"}` | Member |
| 2 | **Supporting document**: the community certificate | `Document` (kind `community_certificate`), `reg.docs.community_certificate` | Member |
| 3 | **Administrative review**: officer decisions with notes | `CommunityVerificationEvent` rows | Officer |
| 4 | **Outcome**: the current status | `CommunityVerification.status` | Officer |

Choosing a community **never** makes a member verified. A declaration without a certificate creates no verification record. "Verified" means only that an officer accepted the certificate. It is not a finding about any scheme's eligibility, because each scheme applies its own official rules.

## Statuses

`pending` (Pending verification) → `under_review` (Under review) → `info_required` (Additional information required) → `verified` (Verified) / `rejected` (Rejected). `withdrawn` is reserved.

Allowed officer moves are enforced on the server in `OFFICER_MOVES` (`src/lib/community-verification.ts`):

| From | To |
|---|---|
| pending | under_review, info_required, verified, rejected |
| under_review | info_required, verified, rejected |
| info_required | under_review, rejected |
| verified | rejected (revocation on later evidence) |

Rules for officer decisions:
- `info_required` and `rejected` need a written reason, which is sent to the member.
- `verified` needs the officer to confirm they compared the certificate with the declared community and the member's name.
- Updates use an optimistic status check, so two officers cannot both decide the same request.

Member resubmission: if a member uploads a new certificate (or changes the declared community) while a request is open, the same request goes back to `pending`. No duplicate record is opened.

## Screens

- **Member**: `/onboarding/verify` shows three cells: 1 Declared, 2 Certificate, 3 BECCI verification (status). It also shows the officer's reason when more information is needed or the request was rejected, the reference (`CV-YYYY-NNNNNN`) and the timeline. The step is not marked Done while information is required or after a rejection.
- **Officer queue**: `/admin/community-verify` has tabs Pending (oldest first), Under review, Information asked, Verified and Rejected, with counts and the age of the oldest pending request. It is in the admin menu under Membership operations.
- **Officer detail**: `/admin/community-verify/[id]` shows:
  - the declared community (marked self-declared)
  - the master-list classification and entry number
  - the **list source** (official or secondary, version, import date)
  - the certificate
  - the full history and earlier requests
  - the decision form, which offers only the allowed moves
- **Member record**: the profile tab shows "Community verification: <status> · <ref>". It shows the status only; the community itself stays behind the audited reveal.

## Access and audit

- Viewing needs Membership operations "see" (Super admin and Membership officer). Deciding needs "full" (the same roles). Moderator, Data steward, Support and Auditor cannot decide, and the server action calls `requireAdmin("operations")` again.
- The certificate is served only by `/api/community-verify/[id]/doc`. That route requires an admin with Membership operations, checks that the document belongs to the member, sends `private, no-store` headers and audits every opening (`community_verification:view_doc`). Anyone else gets 403.
- Every submission, resubmission and decision is written to the audit log (`community_verification:*`), and the member is notified in the app.

## Tests

`scripts/e2e-community-verify.cjs` runs on desktop (1440) and mobile (390). It covers:
- declaration only, which creates no record
- upload, which creates a pending record
- moderator and auditor have no decision form and get 403 on the document
- anonymous access gets 403
- the officer opens the document, which is audited
- under review, then information asked (reason required)
- the member sees the reason and the step is not Done
- the member resubmits: the same record goes back to pending
- verify (comparison tick required)
- 5 history events, 5 audit entries, a notification, and the status on the member record
- Communities import: a non-government URL is refused, a dry run writes nothing, and a membership officer has no import form
