# BECCI — Production & Infrastructure Readiness Report

**Assessment Date:** 2026-12-01  
**Verdict:** **NOT READY FOR CLIENT HANDOVER** (pending branch consolidation, dependency patching, PostgreSQL migration, production build verification, and live credential wiring).

---

## 1. Build & Static Gate Status

| Gate | Command | Result | Notes |
|---|---|---|---|
| Prisma Schema Validation | `npx prisma validate` | ✅ Passed | Valid SQLite schema |
| TypeScript Check | `npx tsc --noEmit` | ✅ Passed | 0 errors (after clearing `.next`) |
| ESLint Check | `npx eslint src --quiet` | ✅ Passed | 0 errors |
| Passport Privacy Unit Suite | `npm run test:passport` | ✅ Passed | 21 / 21 unit assertions |
| Production Build (`next build`) | `npm run build` | ❌ Blocked in Sandbox | `fonts.googleapis.com` unreachable for `Source_Serif_4` (`src/app/layout.tsx`) |

---

## 2. Infrastructure & Security Readiness Checklist

| Control | Current State | Production Requirement |
|---|---|---|
| **Security Headers** | Configured in `next.config.ts` (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `HSTS`) | Verified ✅ (`qa-security-test.cjs`) |
| **Test OTP Safeguard** | `src/lib/bdp.ts` disables `"1234"` when `APP_ENV=production` | Ensure `APP_ENV="production"` & `ALLOW_TEST_OTP=""` in prod secrets |
| **Field Encryption Key** | `src/lib/business-server.ts` throws in prod if `DATA_ENCRYPTION_KEY` is absent | Provision 32-byte random `DATA_ENCRYPTION_KEY` before launch |
| **Database Engine** | SQLite `file:./dev.db` + `prisma db push` in `scripts/prepare-db.mjs` | Migrate `prisma/schema.prisma` to PostgreSQL/Supabase with versioned `prisma migrate deploy` |
| **File Storage & Backups** | Local disk `UPLOAD_DIR` (outside `public/`) | Mount persistent volume outside webroot; add off-site encrypted backup covering DB + `UPLOAD_DIR` |
| **SMS / Email / IDSpay** | Adapters exist; keys blank in `.env.example` | Configure `SMS_PROVIDER`, `SMS_API_KEY`, `IDSPAY_*`, and verify IP allowlist via `/api/egress-ip` |
| **Health Check Endpoint** | ❌ None exists | Add `/api/health` returning DB connectivity status (without leaking secrets) |
| **Dependency Vulnerabilities** | ⚠️ 7 `npm audit` issues (1 critical, 5 high, 1 moderate) | Run coordinated `npm audit` remediation before deployment |
| **Domain Architecture** | `becci.in` public pages untouched | Route `member.becci.in` and `admin.becci.in` to unified BECCI Next.js app behind TLS reverse proxy |
