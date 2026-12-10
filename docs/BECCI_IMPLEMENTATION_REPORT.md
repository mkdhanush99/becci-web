# BECCI — Implementation report (remaining membership gaps)

Branch: `claude/sleepy-sagan-ns1ovd`.

**Production is not changed.** It is still running commit 83f7203. Nothing was deployed.

| Phase | Commit | Scope |
|---|---|---|
| A | `02e2faa` | Membership registration form completed |
| B | `9bd37a4` | Community declaration and verification workflows; official-source dataset handling |
| C | `7b951a1` | State-wise and district-wise administrator permissions |
| D | `5088a56` | State comparison dashboard |
| E | `a6f6927` | Initial membership fee waiver (configurable, approval-gated) |
| Reports | (this commit) | Test, security/privacy and implementation reports |

Earlier, also not deployed:

- `5d26a33`: temporary `/quick` password login, enabled only through an environment variable.

## Completed

### Registration form

- Optional disability status. Answering "Yes" requires explicit consent. The answer is stored encrypted and can only be revealed by an admin, with a reason that is audited.
- Communication, correspondence and permanent addresses as separate fields. Correspondence and permanent can be marked "same as".
- Multiple professional roles; the first one chosen is the main role.
- MSME block with Udyam format checking. It is stored as self-declared.
- Final review screen with an edit link for each section and a guard against submitting twice.

### Community declaration and verification

- **Declaration** is kept separate from **verification**: a `CommunityVerification` record with a CV-YYYY-NNNNNN reference, its status history and officer decisions.
- Officer decisions are: verify, request information, reject, and so on. Each requires a note where needed and a confirmation that the certificate was compared.
- Members see their verification status.
- The certificate document is protected and every access is audited.
- **Official dataset import:**
  - only `.gov.in` and `.nic.in` sources are accepted
  - each import records title, version, publication date and a SHA-256 checksum
  - a dry run comes first
  - rows are never deleted
  - every import is audited

### Jurisdiction

- `state_admin` and `district_admin` roles. Their scope is assigned in Admin users and audited.
- Enforced on the server for:
  - members (list, export, record)
  - applications
  - community verification
  - certificates
  - the audit log
  - server actions
- Out-of-scope requests return 404 and are audited.
- Member state and district are synced on every write, and existing rows were backfilled.

### State dashboard

- Filters: date range in IST, state, district, status, role and metric.
- KPIs, a state bar list, a monthly trend chart, and status and role breakdowns.
- A comparison table that drills down from state to district.
- CSV reports, audited.
- Respects jurisdiction.
- Shows aggregate counts only, with no personal data.

### Fee waiver

- Versioned policy settings:
  - full, percent or fixed amount
  - which categories it covers
  - an application window
  - a limit on how many waivers
  - approval reference and approval date
- **Off by default, with no amount preset.** Only a Super admin can change it, and switching it on requires an approval reference.
- Applied once per member at activation. It is recorded as waived, never as a payment.
- Case-by-case waivers are now recorded as well.
- Report, version history and an audited CSV export.
- Members see the waiver on category lists and on their profile.

### Tests and docs

- Automated tests for every phase on desktop and mobile, plus unit tests. See `BECCI_TEST_REPORT.md`.
- Docs:
  - `BECCI_MEMBERSHIP_FORM_SPECIFICATION.md`
  - `BECCI_COMMUNITY_DATA_SOURCE.md`
  - `BECCI_VERIFICATION_WORKFLOW.md`
  - `BECCI_STATE_ADMINISTRATION.md`
  - `BECCI_FEE_WAIVER.md`
  - `BECCI_SECURITY_AND_PRIVACY.md`
  - `BECCI_TEST_REPORT.md`

## Partially completed

- **Mobile admin record.** Member records and activation remain large-screen pages, as before. On phones, scoped admins can use the lists, community verification and the state dashboard.
- **Saving a registration in progress.** The draft stays on the device, as before. There is no server-side draft. The draft never holds the OTP, a token or disability data.

## Not implemented

- Server-side resume of a registration draft across devices.
- Applying a waiver to renewals. The waiver covers the initial joining fee only, as requested.

## Blocked by external dependency

- **NCBC Central OBC list.** `ncbc.nic.in` refused or reset connections from this build environment.
  - No data was fabricated or substituted.
  - The existing list is labelled "secondary, not re-verified".
  - Once an official file is downloaded, it can be imported from Admin → Castes, which verifies the source and records its version.
- **Udyam / MSME verification.** There is no API credential, so Udyam numbers are format-checked only and stored as unverified.

## Requires policy approval (BECCI)

- **Fee waiver policy.** Whether to have one at all, plus:
  - the amount or percentage
  - which categories it covers
  - the window
  - the limit
  - the approval reference
- Category fees: some categories have no fee set and show "Fee to be announced".
- How long caste certificates are kept after verification.
- Which roles may reveal disability data. Currently Super admin and Membership officer.

## Requires legal review

- Collecting disability status and the wording of its consent (RPwD Act 2016, DPDP Act 2023).
- Collecting caste/community data and certificates, and how long they are kept (DPDP Act 2023).
- The basis for state and district administrators accessing personal data.

## Deployment readiness

**Ready for deployment once you approve. Not deployed.**

1. The build passes.
2. Schema changes are additive and are applied automatically by `scripts/prepare-db.mjs`: `db push`, then the idempotent location backfill.
3. No existing member data is changed or deleted.
4. **Before going live:**
   - Confirm `QUICK_LOGIN`, `TEST_MOBILES`, `TEST_MOBILE_OTP` and `ALLOW_TEST_OTP` are **not** set in the production environment.
   - Assign state and district scopes to any state or district admins.
   - Leave the fee waiver off until BECCI approves a policy.
5. Deploying needs your explicit "DEPLOY".
