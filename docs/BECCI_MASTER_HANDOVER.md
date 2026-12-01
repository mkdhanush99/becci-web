# BECCI master handover

For future Claude sessions, Antigravity and other developers. It supersedes `docs/ANTIGRAVITY_MASTER_HANDOFF.md` for project state. That file remains valid for architecture, rules and Figma.

## Where the code is

| Branch | Contents | Status |
|---|---|---|
| `integration/antigravity` | Claude's work plus all 12 Antigravity branches, conflicts resolved, tested | Pushed; **fast-forward merged into `claude/sleepy-sagan-ns1ovd` at `06d3e83` (owner-approved)** |
| `claude/sleepy-sagan-ns1ovd` | **Working branch: the complete integrated project** | Pushed. Branch all new work from here |
| `antigravity/*` (12) | Original Antigravity commits | Kept as-is; never rewritten |
| `main` | Legacy pre-Figma build (Hostinger staging) | Untouched |

**Done:** the integration was merged into the working branch with owner approval. New work (Claude or Antigravity) branches from `claude/sleepy-sagan-ns1ovd`.

## Read in this order

1. `docs/BECCI_MASTER_STATUS.md`: what works, what doesn't, risks, priorities.
2. `docs/ANTIGRAVITY_FEATURE_AUDIT.md`: feature-by-feature inventory.
3. `docs/BECCI_INTEGRATION_REPORT.md`: how the branches were merged and why routes moved.
4. `PROJECT_RULES.md`, `DECISIONS.md`, `docs/figma/FIGMA_TO_CODE.md`.
5. `docs/ANTIGRAVITY_MASTER_HANDOFF.md`: architecture, Figma pages, environment variables, integrations.

## Route ownership after integration (do not create parallel versions)

- **Networking:**
  - `/networking` holds the Figma O1–O4 networking **preferences** (Claude).
  - `/community` holds member discovery, connections, groups and collaboration (Antigravity, moved from `/networking`).
- **Privacy:**
  - `/settings/privacy` is the Figma P1 privacy centre and `/settings/privacy/visibility` is P3 (Claude).
  - `/settings/privacy/sections` is the interim Passport section configurator (Antigravity, moved). Retire it when the Passport S1 UI is adopted.
- **Referrals:** `/referrals` is the canonical growth tracker. The referral entry points in `/community` and legacy `/app/networking` should be redirected to it (pending decision).
- **Passport:**
  - `src/lib/passport-filter.ts` is the only place that decides Passport content.
  - Hours and locations (Antigravity) and presence, credentials and privacy (Claude) now coexist there, with 26 unit tests.

## How to run everything

```bash
npm install && set -a && . ./.env && set +a && npx prisma db push && npm run seed
npx next dev -p 3000
npx tsc --noEmit && npx eslint src --quiet && npm run test:passport && npx next build
```

End-to-end tests run with the dev server up. Clear `Otp` rows between scripts, or you'll hit the 5-per-hour limit.

```bash
for s in business catalogue presence privacy gallery hours-locations community opportunities innovation-hub marketplace signature meetings-visitors ops hub partnerships mobile-pwa passport dashboard account; do node scripts/e2e-$s.cjs /tmp; done
```

- Several scripts depend on `e2e-business` having created the test business.
- The first run after clearing `.next` can time out while routes compile; run it again.

## Rules that still apply

- Never modify the public site pages or deploy without approval.
- Never introduce Aadhaar OTP or UIDAI integration.
- The dev OTP `1234` never works in production.
- Admin server actions call `requireAdmin()` themselves.
- Sample data must stay labelled.
- Don't add `loading.tsx` above owner-only pages: it turns `notFound()` into HTTP 200 (see the integration report).
