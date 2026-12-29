# BECCI security assessment

Date: 29/12/2026. Scope: member portal, admin console, mobile app (/m), public pages and API routes in this repository.
Baseline: OWASP ASVS 4.0 Level 2. Method: code review of every API route and every exported server action, dependency
scan (`npm audit`), and the automated suite `scripts/e2e-security.cjs` run against a local test server (dev.db,
mock providers). No testing was done against production or any third-party system.

Evidence: `node scripts/e2e-security.cjs` → ALL PASS (9 groups, listed in section 3). Regression after the changes:
e2e-jurisdiction, e2e-admin, e2e-account, e2e-mobile-app, e2e-gallery, e2e-photo, e2e-invoices, e2e-verification,
e2e-community-verify all PASS. e2e-schemes fails waiting for a scheme card on the list page (sample data/UI; the routes
changed here are not involved, not re-verified on the previous build).

## 1. Findings and remediation

| # | Severity | Finding | Fix | Status |
|---|---|---|---|---|
| F1 | High | `/api/doc` (private uploads: caste certificates, Aadhaar, business documents) checked only `role === "admin"`. A deactivated admin, or an admin who passed OTP but not the authenticator code, could open any member's documents; state and district admins were not limited to their jurisdiction; openings were not audited. | Requires an active admin with MFA (`getAdmin`), Membership operations access, the member inside the admin's jurisdiction (`scopeError`), and writes `document:view` to the audit log. | Fixed, tested |
| F2 | Medium | Sessions had no server-side expiry: the 365-day limit was only the cookie's `maxAge`, so a copied token never expired. | `currentSession` refuses sessions older than 365 days. | Fixed, tested |
| F3 | Medium | Admin second factor never expired: one OTP + authenticator code gave console access for 365 days. | Admin MFA is valid for `ADMIN_MFA_HOURS` (default 12, max 24); after that the console asks for OTP + code again. | Fixed, tested |
| F4 | Medium | Cookie-authenticated POST routes `/api/upload`, `/api/scheme-events`, `/api/verify`, `/api/profile-photo`, `/api/passport/pdf` had no origin check (SameSite=Lax cookies already blocked most cross-site posts). | `crossSite()` refuses any request whose browser Origin is another site (403). | Fixed, tested |
| F5 | Low | Admin news/knowledge/event links were stored unchecked and rendered as `href` on public pages (`javascript:` URLs; React 19 also blocks them at render). | Only `http(s)://` links are accepted. | Fixed, tested |
| F6 | Low | No Content-Security-Policy, Permissions-Policy or COOP; `X-Powered-By` exposed. | CSP `object-src 'none'; base-uri 'self'; frame-ancestors 'none'` (`'self'` for the Passport PDF preview), Permissions-Policy (microphone, geolocation, USB, serial, Bluetooth off), COOP `same-origin-allow-popups`, `poweredByHeader: false`. | Fixed, tested |
| F7 | Critical (dev only) | `cross-spawn` command injection (Windows build tooling, not shipped to the server). | `npm audit fix` (lockfile only, no new packages). | Fixed |
| F8 | High (build/server tooling) | 10 high, 1 moderate remain: `prisma` CLI (effect ReDoS, deepmerge-ts), `resend` → html-to-text/htmlparser2/domutils (CPU use on deeply nested HTML), `postcss` via Next.js (build time). Fixes need major upgrades (prisma 8, resend 6, next 16). Inputs to these are our own templates and CSS, not attacker HTML. | Not changed: major upgrades need their own migration and test pass. | Open, accepted for now |

## 2. Assessment by feature

**Sign-in, OTP and sessions**
- Threats: OTP brute force, SMS bombing, session theft, session fixation, test OTP in production.
- Controls: OTP 5-minute expiry, 5 attempts, 60 s resend gap, per-number and per-IP hourly limits (DB-backed); session token 32 random bytes, stored as SHA-256 only; cookie httpOnly, Secure in production, SameSite=Lax; per-device revocation (/settings/devices); test OTP 1234 only when ALLOW_TEST_OTP is set and never in production; new: server-side 365-day expiry.
- Tests: e2e-security §8 (400-day-old token refused, current session still works); e2e-account.
- Remaining risk: `/quick` password access exists when QUICK_LOGIN is set; it must stay unset in production. Rate limiter for search/typing is in-memory (resets on restart).

**Admin console**
- Threats: privilege escalation, stale admin sessions, out-of-jurisdiction access, deactivated staff.
- Controls: `requireAdmin(capability, mode, {scoped})` on every admin page and action (fail closed for state/district admins unless the caller filters by scope); MFA (OTP + TOTP) per session; `adminActive` checked; audit log; new: 12-hour MFA lifetime.
- Tests: e2e-security §5 (member refused on /admin pages), §8 (13-hour-old MFA refused, admin without MFA refused on documents); e2e-admin, e2e-jurisdiction PASS.
- Remaining risk: staff ID + password login has no lockout beyond the rate limit in staff-login; recommend reviewing.

**Private documents and uploads**
- Threats: IDOR on documents, malicious files (HTML/script disguised as PDF), path traversal, oversized uploads.
- Controls: files stored outside /public under random 128-bit names; allow-list PDF/JPG/PNG with magic-byte check; size limits (5 MB, 20 MB for business PDFs); file name regex on every read; anonymous uploads limited to 10 per hour per address; documents readable only through admin-gated routes; new: F1.
- Tests: e2e-security §4, §6, §7 (other member and anonymous refused, fake PDF and HTML refused, admin without MFA refused, super admin allowed).
- Remaining risk: **no malware scanning**. Gallery and document files stay owner-only until scanning exists. Adding ClamAV needs a server package on Hostinger; not done.

**Invoices, quotations, credit notes, customers**
- Threats: IDOR across members, amount tampering, payment-link guessing.
- Controls: every query filtered by `memberId` of the session; private payment links use unguessable tokens; customer payment reports are rate-limited and need the member's confirmation; totals computed on the server.
- Tests: e2e-security §4 (other member gets 404/redirect on invoice, mobile invoice, edit and credit-note pages); e2e-invoices PASS.

**Membership payments (Cashfree)**
- Threats: client-trusted payment status, forged webhooks.
- Controls: the return page never trusts the query string (`settleOrder` asks Cashfree); webhook signature verified; secrets only in server env.
- Tests: e2e-security §3 (unsigned webhook refused); e2e-cashfree suites from earlier work.
- Remaining risk: live keys not yet configured; re-test in Cashfree sandbox before go-live.

**KYC / KYB, community verification**
- Threats: exposure of Aadhaar and caste certificates, fake verified ticks.
- Controls: DigiLocker result fetched server-side by stored transaction id; verified tick only after backend confirmation; certificate documents only to officers with operations access, audited; IDSPay/Cashfree keys server-side only; CIN/Udyam checks need sign-in, JSON, same origin.
- Tests: e2e-security §2 (CIN/Udyam anonymous 401); e2e-verification, e2e-community-verify PASS.

**Businesses, catalogue, gallery, Passport**
- Threats: editing another member's business, leaking private fields on the public Passport.
- Controls: `ownBusiness(me.id, id)` on every action; Passport output built by a server-side privacy filter (no Aadhaar, DOB, private phone/email or street address); vCard uses the filtered view.
- Tests: e2e-security §4 (business identity, catalogue, gallery of another member refused); e2e-gallery ownership PASS.

**Biz Connect, chapters, exchange, consortiums, requirements, messages**
- Threats: acting on records you do not own or lead.
- Controls: actions resolve the session member, then the role (`headOf` for Chapter Heads, consortium participant role, opportunity owner); chapter-head actions check the member is in that chapter.
- Tests: covered by existing suites (e2e-chapters, e2e-consortium, e2e-exchange); not re-run in this pass.

**Public pages, enquiries, invite links**
- Threats: spam, XSS, open redirect.
- Controls: enquiries limited per address hash and per email per day; React escaping; JSON-LD escapes `<`; SVG assets served with a sandbox CSP; links limited to http(s).
- Tests: e2e-security §1, §9.

**Cron, webhooks, monitoring**
- Controls: `CRON_SECRET` bearer on every cron route; signed webhooks; health endpoint reveals only up/down.
- Tests: e2e-security §3 (missing and wrong secret refused on all 7 cron jobs).

**Secrets and configuration**
- Controls: no secrets in git (scan of tracked files found none); `.env*` ignored except `.env.example`; only `NEXT_PUBLIC_SITE_URL` reaches the browser; environment variables edited only in hPanel.

**Database**
- SQL injection: Prisma parameterised queries throughout; the only raw SQL (backup VACUUM, member delete) escapes identifiers and literals and runs for super admin or cron only.
- Tenant isolation: single database; isolation is per member (`memberId` filters) and per jurisdiction for state/district admins (`scopedMemberIds`, `scopeError`).

## 3. Automated security suite

`scripts/e2e-security.cjs` (local server only; refuses production):
1. Security headers on public pages and API: no X-Powered-By, nosniff, HSTS, X-Frame-Options DENY, CSP, Permissions-Policy.
2. Unauthenticated: 10 member pages redirect to sign-in, 4 admin pages to admin sign-in, 8 private APIs refused, CIN/Udyam 401.
3. Cron (7 jobs, missing and wrong secret) and both webhooks (unsigned) refused.
4. Member isolation: second member refused on the first member's invoice (website and app), edit, credit note, documents.
5. A member cannot open admin pages or verification documents.
6. Cross-site POST refused on 8 routes and cross-site DELETE on the profile photo; same-site upload still works; uploaded document refused to another member and to anonymous users.
7. Fake PDF and HTML uploads refused.
8. 400-day session refused; 13-hour admin MFA refused; admin without MFA refused on documents; fresh sessions still work.
9. `javascript:` content link not stored; https link stored.

## 4. Open items (not done in this pass)

| Item | Why not done | Next step |
|---|---|---|
| Malware scanning of uploads | Needs ClamAV or a scanning service on the host | Decide service; until then keep uploads owner/admin-only |
| Strict script CSP (nonces) | Next.js inline scripts need nonce plumbing through middleware; risk of breaking pages | Separate change with full page sweep |
| Major dependency upgrades (prisma 8, resend 6, next 16) | Breaking upgrades | Own migration branch and full regression |
| Distributed rate limiting | In-memory limiter resets on restart (OTP and uploads use the DB already) | Move remaining limits to the DB |
| Centralised log shipping and alerting | Audit log and /admin/monitoring exist in-app; no external SIEM | Choose a log sink |
| Backup restore drill and incident runbook | Backups exist (cron/backup); restore not rehearsed in this pass | Run a timed restore on staging |
| Automated scanning in CI | No CI pipeline in this repository | Add `npm audit` and e2e-security to CI |
| Production deploy of these fixes | Needs your "deploy" and Hostinger connector sign-in | After approval |
