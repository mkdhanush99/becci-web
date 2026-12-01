# BECCI — Security Audit Report

**Target Branch:** `antigravity/qa-audit` (`integration/becci-unified` base + QA security fixes)  
**Audit Date:** 2026-12-01  
**Note:** This is an engineering security audit based on static source review and non-destructive runtime probes — NOT a formal third-party penetration test or security certification.

---

## 1. Security Controls Verified (`scripts/qa-security-test.cjs`)

| Check | Result | Evidence |
|---|---|---|
| HTTP Security Headers (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Strict-Transport-Security`) | **Passed** | `fetch("/")` header inspection in `next.config.ts` & runtime response |
| Unauthenticated API Access (`/api/doc`, `/api/media/*`, `/api/passport/me`, `/api/passport/qr`, `/api/egress-ip`) | **Passed** | Returned HTTP `401` or `403` |
| Unauthenticated Portal/Export Access (`/admin/export`, `/settings/download`, `/dashboard`, `/admin`) | **Passed** | Redirected HTTP `307` to `/sign-in` or `/login` |
| Member Privilege Escalation to Admin APIs & Pages | **Passed** | Member cookie rejected with `403` (`/api/doc`, `/api/egress-ip`) or `307` redirect (`/admin*`) |
| Path Traversal (`/api/doc?f=../../.env`) | **Passed** | Rejected with HTTP `400` via strict regex `^[a-f0-9]{32}\.(pdf\|jpg\|png)$` |
| Magic-Byte Upload Spoofing (HTML payload as `image/jpeg`) | **Passed** | Rejected with HTTP `400` in `saveUpload()` |
| Peer Media IDOR (`/api/media/<peerDocId>`) | **Passed** | Rejected with HTTP `404` (`memberId: m.id` scoped query) |
| Suspended (`HOLD`) Member Session Revocation/Block | **Passed (After Fix)** | `/api/passport/me` returned HTTP `401` after `getMember()` fix |

---

## 2. Vulnerabilities Identified & Remediation Status

| ID | Severity | Area | Status | Notes |
|---|---|---|---|---|
| **H1** | **High** | Suspended (`HOLD`) session enforcement (`admin/actions.ts`, `lib/auth.ts`) | **Fixed & Retested** | Revokes sessions on `HOLD` and blocks `HOLD`/`REJECTED`/`CANCELLED` in `getMember()` |
| **H2** | **High** | Server-side session expiry & mobile-change revocation (`lib/auth.ts`, `settings/actions.ts`) | **Fixed & Retested** | Enforces `SESSION_DAYS` against `Session.createdAt` and revokes other sessions on mobile change |
| **H3** | **High** | `/api/upload` spoofable `X-Forwarded-For` & missing member limit | **Partially Mitigated** | Added `30/hr` authenticated member quota; anonymous `x-forwarded-for` trust depends on upstream reverse proxy |
| **H4** | **High** | npm dependency CVEs (`cross-spawn` critical, `prisma`, `postcss`, `next`) | **Open** | Reported by `npm audit` (7 total vulnerabilities) |
| **H6** | **High** | Streaming `loading.tsx` masks `notFound()` HTTP status as `200` | **Open** | Data is withheld, but HTTP status is `200` on `(member)/businesses/[id]/hours` |
| **M1** | **Medium** | CSV Formula Injection in `/admin/export` | **Fixed** | Leading `=`, `+`, `-`, `@`, `\t`, `\r` escaped with `'` prefix |
| **M2** | **Medium** | Concurrent JSON overwrite risk in `Member.data` / `Post.body` | **Open** | Re-read/transaction guards recommended |

---

## 3. Sensitive Data & Privacy Verification
- **Aadhaar & Community Certificates:** Stored outside `public/` in `UPLOAD_DIR` with randomized 32-hex filenames and served strictly via `/api/doc` (`m.role === "admin"` required).
- **Digital Business Passport Filter (`src/lib/passport-filter.ts`):** `npm run test:passport` passed **21/21 unit tests** proving DOB, gender, parent's name, community, Aadhaar, home street/city/PIN, and private contact channels never reach public or peer Passport JSON/vCard payloads.
- **Public Website (`becci.in`) & Secrets:** Zero modifications to public pages; `.env` is gitignored (`git ls-files .env*` confirms only `.env.example` tracked).
