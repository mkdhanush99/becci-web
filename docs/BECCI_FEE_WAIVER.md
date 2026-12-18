# BECCI — Initial membership fee waiver

Status: built and tested. **No policy is set.** The waiver stays off, and no amount exists anywhere in the code, until a Super admin records a BECCI-approved policy.

## Where

| Surface | Path | Access |
|---|---|---|
| Settings, history, report | `/admin/fee-waiver` | View: Membership operations (Super admin, Membership officer). Edit: Super admin only (`admins` act). State and district admins are not allowed. Auditor is refused. |
| CSV report | `/admin/fee-waiver/export` | Same as view; every download is audited (`fee_waiver:export`). |
| Activation | Member record → Membership → Activate membership | Shows each category's fee, waiver and payable amount, plus any waiver already recorded. |
| Member | `/apply` and `/app` category lists; `/profile` Membership tab | Shows the struck-out fee and the payable amount when the active policy covers the category; once applied, shows "Waived" with fee, waived and payable amounts. It states that a waiver is not a payment and has no receipt. |

## Policy settings (versioned)

Every save creates a new `FeeWaiverPolicy` row (`version` is unique). No row is ever edited or deleted. The highest version is the current policy.

The settings are:

- **Title.**
- **What is waived:** the full joining fee, a percentage (1–100), or a fixed amount in ₹.
- **Categories covered.**
- **Application window (optional):** applications submitted from / until, using IST dates.
- **Limit (optional):** the most waivers allowed under this version.
- **BECCI approval reference and approval date.**
- **Note.**
- **On/off switch.**

The policy cannot be switched on without:

- at least one category,
- an approval reference of 3 or more characters,
- an approval date.

The server checks all of this in `checkPolicy`. The form only displays the result.

Every save is audited as `fee_waiver_policy:v<N>`, with the full settings in the reason.

## Rules at activation (`activateAction`)

These rules apply to a category with a fee:

1. **A waiver is already recorded for the member.** That waiver is reused. A member gets at most one waiver, because `FeeWaiver.memberId` is unique at the database level.
2. **The current policy is on and covers the member.** This means:
   - the policy covers the category,
   - the application was submitted inside the window,
   - the limit has not been reached.

   In that case the payable amount is the fee minus the waiver. Non-void joining payments must add up to at least the payable amount. The officer sees an error message giving the fee, the waiver and the payable amount. The `FeeWaiver` is recorded with source `policy` and the policy version, and is audited as `fee_waiver:policy`.
3. **The member is not eligible and nothing has been paid.** The existing case-by-case rule still applies: a reason of 5 or more characters is required. It is now also recorded as a `FeeWaiver` with source `manual`, and audited as `fee_waiver:manual`.
4. **The status audit entry** (`status:APPROVED→ACTIVE`) carries the fee, the amount waived and the amount payable.

A waived amount never creates a `Payment` or a receipt. This keeps income figures and receipts accurate.

## Data

- `FeeWaiverPolicy` and `FeeWaiver` are additive tables, applied with `prisma db push`.
- No existing table changed and no member data changed.

## Tests

- `npm run test:fee-waiver` runs 4 unit tests on the pure rules.
- `scripts/e2e-fee-waiver.cjs` runs on desktop 1440px and mobile 390px. It covers:
  - the empty state
  - refusal to switch on without an approval reference (typed values are kept)
  - version 1 full waiver: the member sees payable ₹0, activation creates no Payment, and the waiver shows on the member's profile
  - an uncovered category
  - version 2 at 50% with a limit of 1: the payable amount is required, then activation succeeds after payment
  - the limit being reached
  - version 3 with an expired window
  - version 4 switched off, then a case-by-case waiver
  - the one-waiver-per-member database rule
  - report, history and CSV
  - the officer can view but cannot edit
  - the auditor is refused the page and the CSV
  - audit entries

  The admin member record is a large-screen page, so officer activation steps run at desktop width in the mobile pass.

## Requires BECCI decision (not assumed)

- Whether there is a waiver at all, and if so:
  - the amount or percentage
  - which categories it covers
  - the window
  - the limit
  - the approval reference
- Whether a waiver should also apply to renewals. It does not now: the waiver covers the initial joining fee only.
