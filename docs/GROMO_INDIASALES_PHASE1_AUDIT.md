# BECCI × GroMo IndiaSales — Phase 1 technical audit

Status: **audit only. No integration code has been written yet.** Staging cannot be called from here, for the reasons in §4.

## 1. What exists today

| Area | Finding |
|---|---|
| Stack | Next.js 15.5 (App Router, server actions and route handlers), React 19, Prisma 6 on SQLite. Node 22 on Hostinger (`member.becci.in`, alias `admin.becci.in`). Persistent data sits outside the site folder. |
| Member identity | `Member.id` is a cuid (the internal ID). `Member.mobile` is a 10-digit Indian mobile string, unique and verified by OTP at sign-in. `memberNo` is issued on approval; `tempNo` on registration. `name`, `email` and `status` are also stored. |
| Authentication | One member session (`requireMember()` in `src/lib/auth.ts`, cookie `becci_session`). Admin roles use `requireAdmin(cap, see/act)`. **No second auth system is needed:** IndiaSales SSO starts from this session. |
| GroMo / IndiaSales | **Nothing implemented.** It appears only as "not started / future" in `PROJECT_STATUS.md` and `docs/ANTIGRAVITY_MASTER_HANDOFF.md`. There is no duplicate module to reconcile. |
| Integration pattern to reuse | `src/lib/idspay.ts`: a server-only client with credentials from env, an `https`-only base URL (plain HTTP to localhost allowed for a test mock), `AbortSignal.timeout`, `cache: "no-store"` and a typed result. Calls are recorded in the `ApiUsage` table (provider, endpoint, key, status, non-sensitive result). `scripts/mock-idspay.cjs` is a local mock provider for e2e tests. |
| Env conventions | `PROVIDER_*` names read on the server only. `APP_ENV` (development / staging / production) gates test behaviour. `.env.example` lists names without values. Production env is set on Hostinger with a **full-replace** call, so every existing value must be included. |
| Encryption already in repo | `DATA_ENCRYPTION_KEY` (AES-GCM field encryption for registration numbers). This is separate from GroMo's AES-256-CBC request encryption and will not be reused for it. |
| Audit and logging | `audit(actorId, action, target, reason)` writes to `AuditLog`. Monitoring is in `src/lib/monitoring.ts`. Neither logs request bodies. |
| Navigation | The sidebar (`src/design/shell.tsx`, `NAV`) has the groups "Grow your business" and "Manage your business". A **"Financial Services"** item fits under *Manage your business* at `/financial-services`. Nothing else in the portal needs to move. |
| Opportunities module | `/opportunities` covers government schemes and openings and has its own tracking. Financial products are a separate partner flow, so this will be a **new section, not a duplicate** of Opportunities. |

## 2. What the provided information supports (from your message)

The PDF named in the request (*B2B2C agency integration (1).pdf*) **did not reach this workspace**. Only the summary in the message is available. Until the PDF is supplied, the exact request and response fields cannot be confirmed, and per the brief none will be guessed.

Known from the message:
- **Base URLs:** staging `https://agency-api-stg.gromo.in/`, production `https://api.indiasales.club/`.
- **Endpoints:**
  - `POST /api/v1/agency/auth/transfer-token`
  - `POST /api/v1/agency/user/create/enterprise`
  - `POST /api/v1/agency/user/createAndLogin`
- **Headers:** `x-api-key`, `Content-Type: application/json`.
- **Request encryption:**
  - AES-256-CBC on `phoneNumber` and `reportingTo`.
  - The phone number is `JSON.stringify`'d before encryption.
  - The ciphertext is Base64- then URL-encoded.
  - The 16-byte IV is sent in the body; a fresh IV per request.
- **SSO:**
  - The redirect goes to `https://agency-stg.gromo.in/link/{accessToken}` (staging) or `https://www.indiasales.club/link/{accessToken}` (production).
  - The token is single-use and expires after 600 s.
  - The query-parameter login URL is deprecated.
- **Documented responses to handle:** 401, 403, 404, and 409 (user already registered with another partner).

**Missing from the message and needed from the PDF:**
- The JSON key for the IV and the exact name of each body field.
- How the encryption key is encoded (hex, Base64 or raw 32 bytes).
- Whether `reportingTo` is also `JSON.stringify`'d.
- Which other fields `create/enterprise` requires (name, email, etc.).
- The success response shape: where the access token sits, and whether a GroMo user ID is returned.
- The error body shape.
- What exactly 401, 403 and 404 mean for each endpoint.

## 3. Feasibility

| Capability | Feasible now? | Basis |
|---|---|---|
| SSO handoff (create user / transfer token / redirect) | **Yes, once the PDF fields and staging credentials are supplied** | Documented endpoints |
| Category discovery | **No reliable source** | No category API is documented |
| Product listing and details | **No** | No catalogue or product API is documented |
| Eligibility, rates, fees | **No** | Not documented. Will not be invented. |
| Application submission inside BECCI | **No.** Applications happen on IndiaSales after SSO. | Only SSO is documented |
| Application status tracking | **No** | No status API, webhook or report is documented. The UI will say the status is unavailable. |
| Commission / payout | **No** | Not documented. Not in scope. |

The honest Phase 3 scope:
- A *BECCI Financial Services* landing page explaining the partner and the handoff.
- Category tiles **only for categories GroMo confirms in writing**. They are kept in a small config list that starts empty, so no unconfirmed category is shown.
- One consented "Continue to IndiaSales" handoff.
- "Application status: not available from IndiaSales yet."

## 4. Blockers

1. **The PDF is not in the workspace.** Please re-attach *B2B2C agency integration (1).pdf*.
2. **No staging credentials.** These are needed:
   - `GROMO_STAGING_API_KEY`
   - `GROMO_STAGING_ENCRYPTION_KEY`
   - `GROMO_REPORTING_TO_MOBILE` (the BECCI partner "reportingTo" user registered with GroMo)
3. **Network.** This cloud environment's network policy refuses `agency-api-stg.gromo.in` and `agency-stg.gromo.in` (proxy HTTP 403). Live staging tests need these hosts allowed. The key will be stored as an environment secret, never in the repository.
4. **Possible IP allowlisting by GroMo.** Ask whether staging restricts callers by IP. If it does, the Hostinger egress IP must be allow-listed for real tests.

## 5. Questions for the GroMo integration team

**Auth, encryption and SSO**
1. Please send the current version of the PDF. For each endpoint we need the exact request and response JSON, including the IV field name and all required fields for `create/enterprise` and `createAndLogin`.
2. How is the encryption key delivered and encoded: hex, Base64 or a raw 32-byte string? Is `reportingTo` also `JSON.stringify`'d before encryption?
3. In the success responses, where is the transfer token, and is a GroMo user ID returned that we should store?
4. Is `createAndLogin` idempotent for a user who already exists under BECCI? Does it return a token, or 409 or another code? What is the recommended call order for returning users?
5. 409 "registered with another partner": can that member use IndiaSales through BECCI at all, and what should we show them?
6. What exactly do 401, 403 and 404 mean for each endpoint (bad key, inactive partner, unknown user, unknown reportingTo)?
7. Rate limits, timeouts and retry guidance. Is staging restricted by IP allowlist?
8. Is a separate staging `reportingTo` user needed, and which mobile number should it be?

**Products and data**

9. **Product categories.** Which categories are live for BECCI as a partner? For example savings or current accounts, demat or trading, personal, business or home loans, insurance. Is there an API or an approved static feed for them?
10. **Product catalogue and details.** Is there an API or feed for product name, provider, category, eligibility summary, key terms and the official application link?
11. **Deep links.** Can the SSO link land the member directly on a category or product page (a documented path or parameter after `/link/{token}`)?
12. **Application status.** Is there an API, webhook or scheduled report (with a member reference) giving lead and application status? What is the status vocabulary?
13. **Consent and data.** What data does GroMo store about a BECCI member? Is there a DPA, a privacy notice to link to, and any required consent wording?
14. **Commission and payout.** Is there a reporting API, or only the partner dashboard? (Out of scope for now; asked so we can plan.)
15. **Production.** What is the go-live checklist: production key issuance, IP allowlist, UAT sign-off?

## 6. Configuration (placeholders, no values)

```
GROMO_ENV=staging
GROMO_STAGING_API_BASE_URL=https://agency-api-stg.gromo.in
GROMO_STAGING_WEB_BASE_URL=https://agency-stg.gromo.in
GROMO_STAGING_API_KEY=            # from GroMo; server-only secret
GROMO_STAGING_ENCRYPTION_KEY=     # from GroMo; server-only secret
GROMO_REPORTING_TO_MOBILE=        # BECCI partner user registered with GroMo
GROMO_TIMEOUT_MS=10000
```

- Production variables (`GROMO_PRODUCTION_*`) will not be added or read until production is approved.
- `GROMO_ENV=production` will be refused unless `APP_ENV=production`.

## 7. Implementation plan (Phases 2–4, after the blockers clear)

**Phase 2 — server-only service (`src/lib/gromo.ts`)**
- Config is read from env and validated: https only (plain HTTP to localhost allowed for a test mock), and a staging/production guard.
- `encryptField(value)`: AES-256-CBC with a fresh random 16-byte IV per request, then Base64, then URL-encode, exactly as the PDF specifies.
- `ensureUserAndToken(member)`:
  - If the member has no stored link, it calls `createAndLogin`; otherwise `transfer-token`.
  - If `transfer-token` returns 404 (user not found), it falls back to create.
  - 409 is stored as a permanent "registered with another partner" state and shown plainly.
  - 401 and 403 are reported as a configuration error for admins and as "temporarily unavailable" to the member.
- Timeout via `AbortSignal.timeout`. No automatic retry on create, so no duplicate users.
- **Duplicate prevention:**
  - A new `PartnerLink` table: memberId, provider `"gromo"`, environment, state (`linked`, `conflict_409`), partner user ID if one is returned, linkedAt, and a `@@unique` on member, provider and environment.
  - Creation is serialised per member with a conditional insert.
- **Logging:**
  - `ApiUsage` records the provider, endpoint name, *memberId* (never the mobile), status code and latency.
  - The API key, encryption key, IV, ciphertext, phone number and token are never logged.
  - Admin-visible errors carry the status code only.
- **Handoff route:** `POST /financial-services/continue`.
  - Requires a signed-in member, same origin (the existing `same-origin.ts` check) and explicit consent in the form.
  - It generates the token and answers with a 303 redirect to `{WEB_BASE}/link/{token}`.
  - The token never reaches HTML, JSON, storage or logs. It appears only in the redirect `Location` header.
  - It is generated fresh on every click (single-use, 600 s).
- **Consent:** a checkbox stating that BECCI will share the member's mobile number with GroMo IndiaSales to create their account. Recorded with a timestamp in `PartnerLink`, and audited.

**Phase 3 — UI, in the approved BECCI design system**
- `/financial-services`, added to the "Manage your business" nav group.
- Content:
  - What the service is.
  - Who processes applications (IndiaSales and the financial institution).
  - Category tiles only for categories GroMo confirms; until then, a single "Explore products on IndiaSales" handoff.
  - A consent step.
  - A clear "You are leaving BECCI" interstitial.
  - "Application status: not available yet".
- **States:** not configured (admin message), 409 conflict, temporarily unavailable, success redirect.

**Phase 4 — testing**
- **Automated:**
  - A local mock GroMo server (like `mock-idspay.cjs`) implementing the documented endpoints. It checks headers and that the request decrypts correctly.
  - e2e cases for tests 1–12. The token is never in the page source, and no secrets appear in client bundles (a grep of `.next/static`).
- **Real staging:** run tests 1–12 with GroMo test numbers only, once the PDF, credentials and network access are available.
- The integration will not be called complete before real staging passes.
