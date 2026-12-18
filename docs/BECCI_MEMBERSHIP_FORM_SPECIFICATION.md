# BECCI — Membership Registration Form Specification

Route: `/register/details` (one form → review screen → OTP). Code: `src/app/register/details/RegistrationWizard.tsx`
(UI) and `src/app/register/actions.ts` (`validateRegistration`, `submitRegistration` — all rules enforced server-side).

## Sections

| # | Section | Fields | Rules |
|---|---|---|---|
| 1 | About you | Full name; Date of birth (wheel date picker, no free text); Age (derived, read-only); Gender (Male / Female / Others); Disability status (optional) | Name ≥2 chars with letters. DOB YYYY-MM-DD, not in the future, age ≤120. Disability: Yes/No or unanswered; "Yes" requires explicit consent. |
| 2 | Your addresses | **Address for communication**: State, District (list for TG/AP, free text elsewhere), Door/Building, Street/Locality, Village/Town/City, PIN, Country (India). **Correspondence** and **Permanent**: "Same as address for communication" (ticked by default) or the same field set. | All address fields required for each address that is not "same". PIN `^[1-9]\d{5}$`. |
| 3 | Your caste | State-filtered caste picker (from the master list for the communication state), or "Others" + declared name | Must exist in the master list for that state, else declared as typed. Recorded as **self-declared** only. |
| 4 | Work and business | Roles (multi-select; first chosen = main role). MSME block only when a chosen role may run an enterprise (business, professional, artisan, homemaker): MSME registered Yes/No; if Yes, Udyam number + enterprise category (Micro/Small/Medium) | ≥1 role. Udyam format `UDYAM-XX-00-0000000` (format check only; stored `verified: false`). |
| 5 | Mobile and email | Mobile (+91, required), Email (optional), Terms & Privacy consent (required), programme updates (optional) | Mobile `^[6-9]\d{9}$`. |
| — | Review | Every section summarised with **Edit** per section; declaration text; **Confirm and send code** | Duplicate submission blocked (button disabled + in-flight guard). Server re-validates everything. |

## Storage

- `Member` columns: `name`, `email`, `dob`, `profession` (main role), `communityId`.
- `Member.data.reg`: personal, `addresses.{communication,correspondence,permanent}` (`sameAs` when reused),
  legacy keys `state/district/addressLine1-3/pin` kept for compatibility, `professions[]`, `msme`,
  `communityDeclaration { declaredAt, basis: "self-declared" }`, `consentRecord`.
- `Member.data.bdp.roles[] / primaryRole`.
- **Disability status** is *not* in `reg`. It is stored AES-256-GCM encrypted at `Member.data.sensitive.disability`
  together with its consent record, and is readable only through the admin "Reveal with reason" flow
  (`members.reveal` capability: Super admin, Membership officer), which writes an audit entry first.

## Save and resume

The draft is kept in the browser (`localStorage`, key `bdp-registration-draft-v4`) until the code is confirmed.
It never contains the OTP, a session token or disability status.

## Tests

`scripts/e2e-registration.cjs` — desktop runs every optional path (disability + consent, separate correspondence
address, two roles, MSME with Udyam validation); mobile runs the shortest valid path (no disability answer, same
addresses, student role, no MSME question). Both verify the review screen, edit-and-return, storage shape,
encryption of disability status and that it never reaches the device draft.
