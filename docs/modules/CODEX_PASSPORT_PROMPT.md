# Paste-ready prompt for Codex — Digital Passport presentation package

Give Codex: (1) this prompt, (2) repo access to `mkdhanush99/becci-web` (branch `main` or the latest working branch), (3) `docs/modules/PASSPORT_BRIEF.md`, (4) the Figma frames S0–S6 screenshots in `docs/figma/frames/` (or Figma access to file `y1VDrC77dlWtHoWtphn4qO`).

---

You are implementing an isolated **presentation-only** module for the BECCI Digital Passport in an existing Next.js 15 / React 19 / TypeScript strict / Tailwind v4 repository.

Follow `docs/modules/PASSPORT_BRIEF.md` exactly. It is the specification. Do not deviate from it.

Rules:
1. Work on a new branch `codex/passport-ui`. Do not touch `main`.
2. Only create files at the paths listed in brief §4 (components under `src/design/passport/`) and the pages listed there (`src/app/(member)/passport/**`, `src/app/p/[slug]/**`).
3. Use the TypeScript contract in brief §5 verbatim. Put it in `src/lib/passport-types.ts`. Do not rename or add fields.
4. Feed pages from a mock file `src/design/passport/mock.ts` exporting sample `PassportView`, `PassportHub`, `PassportConfig` objects. Pages import data through ONE function per page (`loadView`, `loadHub`, `loadConfig`) defined in `src/design/passport/data.ts` that currently returns the mocks. Claude Code will replace that file only.
5. Reuse existing components from `src/design/ui.tsx`, `src/design/interactive.tsx`, `src/design/flow.tsx`, `src/design/shell.tsx` and tokens from `src/app/globals.css`. Do not duplicate them. Do not edit them.
6. Do not edit any protected file listed in brief §11. Do not edit `prisma/`, `src/lib/` (except creating `passport-types.ts`), `src/app/register/**`, `src/app/onboarding/**`, `package.json`, or lockfiles.
7. No new npm dependencies. No database, server actions, API routes, QR generation, PDF generation, auth, or fetch calls. Render QR as a placeholder `<div>` slot with prop `qrSvg?: string`.
8. Never render fields marked protected in brief §7 (Aadhaar, caste/community certificate, private mobile/email, residential address). Public page `/p/[slug]` shows only what `PassportView` contains.
9. No verified badge unless `view.verified === true` (or the equivalent field in §5).
10. Responsive: 360, 768, 1024, 1440 px (brief §8). Keyboard focus visible, AA contrast, reduced motion respected.
11. Must pass: `npx tsc --noEmit` and `npx eslint .` with zero errors.

Deliver:
- One pull request / branch `codex/passport-ui` with only the files above.
- `docs/modules/passport-package/NOTES.md`: files added, any assumption, any place the brief was ambiguous.
- Screenshots at 360 and 1440 px for each screen in `docs/modules/passport-package/screens/`.

Do not redesign. Match Figma frames S0–S6.
