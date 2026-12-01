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

## Passport contract
`PassportView` / `PassportHub` / `PassportConfig` are defined in `docs/modules/PASSPORT_BRIEF.md` §5. They become `src/lib/passport-types.ts` at adoption.
